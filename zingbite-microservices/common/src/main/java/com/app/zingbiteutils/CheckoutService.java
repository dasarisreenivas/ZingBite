package com.app.zingbiteutils;

import com.app.zingbitemodels.ComboMapping;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Payment;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.StockRequest;
import com.app.zingbitemodels.User;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import jakarta.persistence.LockModeType;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Transactional, idempotent checkout service with atomic menu and combo ingredient stock reservation.
 */
public final class CheckoutService {

    private static final Logger LOGGER = LoggerFactory.getLogger(CheckoutService.class);
    private static final int MAX_LINE_ITEMS = 100;
    private static final int MAX_ITEM_QTY = 500;

    private CheckoutService() {}

    public static JsonObject create(int userId, JsonObject input) throws Exception {
        if (input == null) {
            throw new IllegalArgumentException("Checkout payload is required");
        }

        String paymentMethod = readString(input, "paymentMethod", "UPI");
        boolean isCashOnDelivery = "COD".equalsIgnoreCase(paymentMethod);
        boolean isRazorpay = "Razorpay".equalsIgnoreCase(paymentMethod);
        boolean isTestPayment = PaymentService.isPaymentTestMode() && "UPI".equalsIgnoreCase(paymentMethod);
        if (!isCashOnDelivery && !isRazorpay && !isTestPayment) {
            throw new IllegalArgumentException("Unsupported payment method");
        }

        JsonArray itemsArray = input.has("items") && input.get("items").isJsonArray()
                ? input.getAsJsonArray("items")
                : new JsonArray();
        if (itemsArray.isEmpty() || itemsArray.size() > MAX_LINE_ITEMS) {
            throw new IllegalArgumentException("Order must contain between 1 and 100 items");
        }

        Integer requestedRestaurantId = readInt(input, "restaurantId");
        String requestId = readString(input, "requestId", null);
        if (requestId == null) {
            requestId = readString(input, "checkoutKey", null);
        }
        String scopedCheckoutKey = buildScopedCheckoutKey(userId, requestId);

        String requestedAddress = readString(input, "deliveryAddress", null);
        String requestedPhone = readString(input, "deliveryPhone", null);
        Double requestedLat = readDouble(input, "latitude");
        Double requestedLng = readDouble(input, "longitude");
        if ((requestedLat != null) != (requestedLng != null)) {
            throw new IllegalArgumentException("Delivery latitude and longitude must be provided together");
        }

        String couponCode = readString(input, "couponCode", "");
        String mockWeatherParam = PaymentService.isPaymentTestMode() ? readString(input, "mockWeather", null) : null;

        List<RawLine> rawLines = parseRawLines(itemsArray);

        Orders createdOrder = null;
        double total = 0.0;
        String fingerprint = null;
        boolean reusedExisting = false;

        try (Session dbSession = DBUtils.openSession()) {
            Transaction tx = dbSession.beginTransaction();
            try {
                User dbUser = dbSession.get(User.class, userId);
                if (dbUser == null) {
                    throw new IllegalArgumentException("Customer account not found");
                }
                if (Boolean.TRUE.equals(dbUser.getBlocked())) {
                    throw new SecurityException("Your account has been blocked and you cannot place orders.");
                }

                Map<Integer, Integer> orderedQuantities = aggregateOrderedItems(dbSession, dbUser, rawLines);
                if (orderedQuantities.isEmpty()) {
                    throw new IllegalArgumentException("Order must contain at least one item");
                }

                int restaurantId = resolveRestaurantId(dbSession, requestedRestaurantId, orderedQuantities);
                Restaurant restaurant = dbSession.get(Restaurant.class, restaurantId);
                if (restaurant == null || !restaurant.isOpen()) {
                    throw new IllegalArgumentException("Restaurant is currently closed");
                }

                String deliveryAddress = resolveDeliveryAddress(requestedAddress, dbUser);
                String deliveryPhone = resolveDeliveryPhone(requestedPhone, dbUser);
                double latitude = resolveCoordinate(requestedLat, dbUser.getLatitude());
                double longitude = resolveCoordinate(requestedLng, dbUser.getLongitude());
                validateCoordinates(latitude, longitude);

                fingerprint = computeFingerprint(
                        userId, restaurantId, paymentMethod, couponCode,
                        deliveryAddress, deliveryPhone, latitude, longitude, orderedQuantities);

                if (scopedCheckoutKey != null) {
                    Orders existing = findByCheckoutKey(dbSession, scopedCheckoutKey);
                    if (existing != null) {
                        JsonObject replay = buildReplayResponse(dbSession, existing, userId, fingerprint);
                        tx.commit();
                        return replay;
                    }
                }

                Map<Integer, List<ComboMapping>> comboMappingsByComboId = loadComboMappings(dbSession, orderedQuantities.keySet());
                Map<Integer, Integer> constituentDemand = new TreeMap<>();
                for (Map.Entry<Integer, Integer> entry : orderedQuantities.entrySet()) {
                    List<ComboMapping> mappings = comboMappingsByComboId.get(entry.getKey());
                    if (mappings != null) {
                        for (ComboMapping mapping : mappings) {
                            constituentDemand.merge(mapping.getConstituentMenuId(), entry.getValue(), Math::addExact);
                        }
                    }
                }

                Set<Integer> menuIdsToLock = new TreeSet<>();
                menuIdsToLock.addAll(orderedQuantities.keySet());
                menuIdsToLock.addAll(constituentDemand.keySet());

                Map<Integer, Menu> lockedMenus = new LinkedHashMap<>();
                for (Integer menuId : menuIdsToLock) {
                    Menu locked = dbSession.find(Menu.class, menuId, LockModeType.PESSIMISTIC_WRITE);
                    if (locked == null || locked.getRestaurant() == null
                            || locked.getRestaurant().getRestaurantId() != restaurantId) {
                        throw new IllegalArgumentException("Item does not belong to the selected restaurant");
                    }
                    lockedMenus.put(menuId, locked);
                }

                Map<Integer, StockRequest> approvedRequests = new HashMap<>();
                double subtotal = validateStockAndComputeSubtotal(
                        dbSession, userId, orderedQuantities, constituentDemand, lockedMenus, approvedRequests);

                SurgePricingService.SurgeDetails surgeDetails =
                        SurgePricingService.calculateSurge(latitude, longitude, mockWeatherParam);
                CartPricingUtils.Totals calculatedTotals =
                        CartPricingUtils.calculateTotals(subtotal, couponCode, surgeDetails.getMultiplier());

                total = calculatedTotals.total;
                if (!Double.isFinite(total) || total < 0.0 || total > 10_000_000.0) {
                    throw new IllegalArgumentException("Calculated order total is invalid");
                }

                Orders order = new Orders();
                order.setUserId(userId);
                order.setRestaurantId(restaurant);
                order.setOrderTime(new SimpleDateFormat("MMMM dd, yyyy").format(new Date()));
                order.setTotalAmount((float) total);
                order.setOrderStatus(isCashOnDelivery ? OrderStatus.PLACED : OrderStatus.PENDING_PAYMENT);
                order.setPaymentMethod(paymentMethod);
                order.setStatusUpdatedAt(new Date());
                order.setSurgeMultiplier(surgeDetails.getMultiplier());
                order.setSurgeFee(calculatedTotals.surgeFee);
                order.setSurgeReason(surgeDetails.getReason());
                order.setCheckoutKey(scopedCheckoutKey);
                order.setCheckoutFingerprint(fingerprint);
                order.setDeliveryAddress(deliveryAddress);
                order.setDeliveryPhone(deliveryPhone);
                order.setDeliveryLatitude(latitude);
                order.setDeliveryLongitude(longitude);

                dbSession.persist(order);
                dbSession.flush();

                Map<Integer, Integer> remainingDeducted = deductStockAtomically(
                        dbSession, orderedQuantities, constituentDemand, lockedMenus);

                persistOrderItems(
                        dbSession, order.getOrderId(), orderedQuantities, comboMappingsByComboId,
                        lockedMenus, approvedRequests, remainingDeducted);

                OrderHistory history = new OrderHistory();
                history.setOrderId(order.getOrderId());
                history.setUserID(userId);
                history.setOrderDate(new Date());
                history.setTotalAmount(total);
                history.setOrderStatus(isCashOnDelivery ? "Placed" : "Pending Payment");
                dbSession.persist(history);

                Payment payment = new Payment(order.getOrderId(), total, paymentMethod);
                payment.setStatus(isCashOnDelivery ? "COD_PENDING" : "PENDING");
                dbSession.persist(payment);

                if (isCashOnDelivery) {
                    restaurant.setTotalOrders(restaurant.getTotalOrders() + 1);
                    dbSession.merge(restaurant);
                }

                Date now = new Date();
                for (StockRequest sr : approvedRequests.values()) {
                    sr.setStatus("FULFILLED");
                    sr.setUpdatedAt(now);
                    dbSession.merge(sr);
                }

                tx.commit();
                createdOrder = order;
            } catch (Exception e) {
                if (tx != null && tx.isActive()) {
                    tx.rollback();
                }
                if (scopedCheckoutKey != null && isConstraintViolation(e)) {
                    reusedExisting = true;
                } else {
                    throw e;
                }
            }
        }

        if (reusedExisting) {
            try (Session replaySession = DBUtils.openSession()) {
                Orders existing = findByCheckoutKey(replaySession, scopedCheckoutKey);
                if (existing == null) {
                    throw new IllegalStateException("Concurrent checkout conflict");
                }
                return buildReplayResponse(replaySession, existing, userId, fingerprint);
            }
        }

        int orderId = createdOrder.getOrderId();
        invalidateOrderCaches(userId);

        JsonObject response = new JsonObject();
        response.addProperty("success", true);
        response.addProperty("orderId", "ZB-" + orderId);
        response.addProperty("amount", total);

        if (isCashOnDelivery) {
            PaymentService.getInstance().notifyOrderPlaced(orderId, "COD order placed");
            return response;
        }

        if (isRazorpay) {
            if (total <= 0.0) {
                response.addProperty("requiresPayment", false);
                PaymentService.getInstance().processOrderCapture(orderId, "FREE_COUPON_ZB_" + orderId, paymentMethod);
                return response;
            }
            try {
                int amountInPaise = (int) Math.round(total * 100);
                String razorpayOrderId = RazorpayUtils.createRazorpayOrder(amountInPaise, "ZB-" + orderId);
                saveRazorpayOrderId(orderId, razorpayOrderId);
                response.addProperty("razorpayOrderId", razorpayOrderId);
                response.addProperty("requiresPayment", true);
            } catch (Exception rpEx) {
                LOGGER.warn("[CheckoutService] Failed to create Razorpay order for ZB-{}: {}", orderId, rpEx.getMessage());
                if (PaymentService.isPaymentTestMode()) {
                    String mockRazorpayOrderId = "order_mock_" + System.currentTimeMillis() + "_" + orderId;
                    saveRazorpayOrderId(orderId, mockRazorpayOrderId);
                    response.addProperty("razorpayOrderId", mockRazorpayOrderId);
                    response.addProperty("requiresPayment", true);
                } else {
                    PaymentService.getInstance().processOrderCancellation(orderId, "Unable to initialize Razorpay checkout");
                    clearCheckoutKeyOnFailedInit(orderId);
                    throw new java.io.IOException("Unable to initialize payment checkout", rpEx);
                }
            }
        }
        return response;
    }

    private static List<RawLine> parseRawLines(JsonArray itemsArray) {
        List<RawLine> lines = new ArrayList<>(itemsArray.size());
        for (JsonElement itemEl : itemsArray) {
            if (!itemEl.isJsonObject()) {
                throw new IllegalArgumentException("Each order item must be an object");
            }
            JsonObject itemObj = itemEl.getAsJsonObject();
            if (!itemObj.has("id") || !itemObj.has("qty")
                    || !itemObj.get("id").isJsonPrimitive() || !itemObj.get("qty").isJsonPrimitive()) {
                throw new IllegalArgumentException("Each order item requires numeric id and qty");
            }
            int itemId;
            int qty;
            try {
                itemId = itemObj.get("id").getAsInt();
                qty = itemObj.get("qty").getAsInt();
            } catch (RuntimeException ex) {
                throw new IllegalArgumentException("Each order item requires valid integer id and qty", ex);
            }
            if (qty < 1 || qty > MAX_ITEM_QTY) {
                throw new IllegalArgumentException("Item quantity must be between 1 and 500");
            }
            lines.add(new RawLine(itemId, qty));
        }
        return lines;
    }

    private static Map<Integer, Integer> aggregateOrderedItems(Session dbSession, User dbUser, List<RawLine> rawLines) {
        Map<Integer, Integer> combined = new TreeMap<>();
        Integer resolvedCombo888 = null;
        for (RawLine line : rawLines) {
            int itemId = line.itemId;
            if (PaymentService.isPaymentTestMode()
                    && itemId == 888
                    && dbUser.getEmail() != null
                    && dbUser.getEmail().endsWith("@example.com")) {
                if (resolvedCombo888 == null) {
                    List<Integer> list = dbSession.createQuery(
                            "select menuId from Menu where type = 'COMBO' order by menuId desc", Integer.class).list();
                    resolvedCombo888 = (list != null && !list.isEmpty()) ? list.get(0) : itemId;
                }
                itemId = resolvedCombo888;
            }
            int nextQty = Math.addExact(combined.getOrDefault(itemId, 0), line.qty);
            if (nextQty > MAX_ITEM_QTY) {
                throw new IllegalArgumentException("Combined item quantity must be between 1 and 500");
            }
            combined.put(itemId, nextQty);
        }
        return combined;
    }

    private static int resolveRestaurantId(Session dbSession, Integer requestedRestaurantId, Map<Integer, Integer> orderedQuantities) {
        if (requestedRestaurantId != null && requestedRestaurantId > 0) {
            return requestedRestaurantId;
        }
        int firstMenuId = orderedQuantities.keySet().iterator().next();
        Integer restId = dbSession.createQuery(
                "select m.restaurant.restaurantId from Menu m where m.menuId = :id", Integer.class)
                .setParameter("id", firstMenuId)
                .uniqueResult();
        if (restId == null) {
            throw new IllegalArgumentException("Restaurant not found");
        }
        return restId;
    }

    private static Map<Integer, List<ComboMapping>> loadComboMappings(Session dbSession, Set<Integer> orderedMenuIds) {
        Map<Integer, List<ComboMapping>> byCombo = new HashMap<>();
        if (orderedMenuIds.isEmpty()) {
            return byCombo;
        }
        List<Integer> comboIds = dbSession.createQuery(
                "select m.menuId from Menu m where m.menuId in :ids and m.type = 'COMBO'", Integer.class)
                .setParameter("ids", orderedMenuIds)
                .list();
        if (comboIds.isEmpty()) {
            return byCombo;
        }
        List<ComboMapping> mappings = dbSession.createQuery(
                "from ComboMapping where comboMenuId in :comboIds", ComboMapping.class)
                .setParameter("comboIds", comboIds)
                .list();
        for (ComboMapping mapping : mappings) {
            byCombo.computeIfAbsent(mapping.getComboMenuId(), ignored -> new ArrayList<>()).add(mapping);
        }
        return byCombo;
    }

    private static double validateStockAndComputeSubtotal(
            Session dbSession,
            int userId,
            Map<Integer, Integer> orderedQuantities,
            Map<Integer, Integer> constituentDemand,
            Map<Integer, Menu> lockedMenus,
            Map<Integer, StockRequest> approvedRequests) {

        double subtotal = 0.0;
        for (Map.Entry<Integer, Menu> entry : lockedMenus.entrySet()) {
            int menuId = entry.getKey();
            Menu menu = entry.getValue();
            int orderedQty = orderedQuantities.getOrDefault(menuId, 0);
            int constQty = constituentDemand.getOrDefault(menuId, 0);
            int totalRequired = Math.addExact(orderedQty, constQty);

            if (constQty > 0 && !menu.isAvailable()) {
                throw new IllegalArgumentException("Combo ingredient is currently unavailable: " + menu.getMenuName());
            }
            if (constQty > 0 && constQty > menu.getQuantity()) {
                throw new IllegalArgumentException(
                        "Requested combo ingredient (" + constQty + ") for " + menu.getMenuName()
                                + " exceeds available stock (" + menu.getQuantity() + ").");
            }

            if (orderedQty > 0) {
                if (!Double.isFinite(menu.getPrice()) || menu.getPrice() < 0.0) {
                    throw new IllegalArgumentException("Item has an invalid server price");
                }
                boolean hasApprovedRequest = false;
                if (totalRequired > menu.getQuantity()) {
                    if (constQty > 0) {
                        throw new IllegalArgumentException(
                                "Requested quantity (" + totalRequired + ") for " + menu.getMenuName()
                                        + " exceeds available stock (" + menu.getQuantity() + ").");
                    }
                    StockRequest approved = dbSession.createQuery(
                            "from StockRequest where customerId = :cid and menuItemId = :mid "
                                    + "and status = 'APPROVED' and requestedQuantity >= :qty order by id desc",
                            StockRequest.class)
                            .setParameter("cid", userId)
                            .setParameter("mid", menuId)
                            .setParameter("qty", orderedQty)
                            .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                            .setMaxResults(1)
                            .uniqueResult();
                    if (approved != null) {
                        hasApprovedRequest = true;
                        approvedRequests.put(menuId, approved);
                    } else {
                        throw new IllegalArgumentException(
                                "Requested quantity (" + totalRequired + ") for " + menu.getMenuName()
                                        + " exceeds available stock (" + menu.getQuantity() + ") and requires restaurant approval.");
                    }
                }
                if (!menu.isAvailable() && !hasApprovedRequest) {
                    throw new IllegalArgumentException("Item is currently unavailable: " + menu.getMenuName());
                }
                subtotal += menu.getPrice() * orderedQty;
            }
        }
        return subtotal;
    }

    private static Map<Integer, Integer> deductStockAtomically(
            Session dbSession,
            Map<Integer, Integer> orderedQuantities,
            Map<Integer, Integer> constituentDemand,
            Map<Integer, Menu> lockedMenus) {

        Map<Integer, Integer> totalDeductedByMenu = new HashMap<>();
        for (Map.Entry<Integer, Menu> entry : lockedMenus.entrySet()) {
            int menuId = entry.getKey();
            Menu menu = entry.getValue();
            int demand = orderedQuantities.getOrDefault(menuId, 0) + constituentDemand.getOrDefault(menuId, 0);
            int deducted = Math.min(Math.max(0, menu.getQuantity()), demand);
            int remaining = Math.max(0, menu.getQuantity() - deducted);
            menu.setQuantity(remaining);
            if (remaining <= 0) {
                menu.setAvailable(false);
            }
            dbSession.merge(menu);
            totalDeductedByMenu.put(menuId, deducted);
        }
        return totalDeductedByMenu;
    }

    private static void persistOrderItems(
            Session dbSession,
            int orderId,
            Map<Integer, Integer> orderedQuantities,
            Map<Integer, List<ComboMapping>> comboMappingsByComboId,
            Map<Integer, Menu> lockedMenus,
            Map<Integer, StockRequest> approvedRequests,
            Map<Integer, Integer> remainingDeductedByMenu) {

        for (Map.Entry<Integer, Integer> entry : orderedQuantities.entrySet()) {
            int menuId = entry.getKey();
            int qty = entry.getValue();
            Menu menu = lockedMenus.get(menuId);
            int availablePool = remainingDeductedByMenu.getOrDefault(menuId, 0);
            int reservedForLine = Math.min(qty, availablePool);
            remainingDeductedByMenu.put(menuId, availablePool - reservedForLine);

            OrderItem orderItem = new OrderItem(orderId, menuId, qty, menu.getPrice() * qty);
            orderItem.setReservedQuantity(reservedForLine);
            StockRequest approval = approvedRequests.get(menuId);
            if (approval != null) {
                orderItem.setStockRequestId(approval.getId());
            }
            dbSession.persist(orderItem);

            List<ComboMapping> mappings = comboMappingsByComboId.get(menuId);
            if (mappings != null) {
                for (ComboMapping mapping : mappings) {
                    int constMenuId = mapping.getConstituentMenuId();
                    int constPool = remainingDeductedByMenu.getOrDefault(constMenuId, 0);
                    int reservedConst = Math.min(qty, constPool);
                    remainingDeductedByMenu.put(constMenuId, constPool - reservedConst);

                    OrderItem constituentItem = new OrderItem(orderId, constMenuId, qty, 0.0);
                    constituentItem.setReservedQuantity(reservedConst);
                    dbSession.persist(constituentItem);
                }
            }
        }
    }

    private static Orders findByCheckoutKey(Session session, String scopedKey) {
        return session.createQuery("from Orders where checkoutKey = :key", Orders.class)
                .setParameter("key", scopedKey)
                .uniqueResult();
    }

    private static JsonObject buildReplayResponse(Session session, Orders existing, int userId, String fingerprint) {
        if (existing.getUserId() != userId || !Objects.equals(existing.getCheckoutFingerprint(), fingerprint)) {
            throw new IllegalStateException("Checkout request key does not match the original order details");
        }
        Payment payment = session.createQuery("from Payment where orderId = :oid", Payment.class)
                .setParameter("oid", existing.getOrderId())
                .uniqueResult();
        JsonObject replay = new JsonObject();
        replay.addProperty("success", true);
        replay.addProperty("orderId", "ZB-" + existing.getOrderId());
        replay.addProperty("amount", existing.getTotalAmount());
        replay.addProperty("replayed", true);
        if ("Razorpay".equalsIgnoreCase(existing.getPaymentMethod())) {
            if (existing.getTotalAmount() <= 0.0f) {
                replay.addProperty("requiresPayment", false);
            } else {
                replay.addProperty("requiresPayment", true);
                if (payment != null && payment.getRazorpayOrderId() != null) {
                    replay.addProperty("razorpayOrderId", payment.getRazorpayOrderId());
                }
            }
        }
        return replay;
    }

    private static void saveRazorpayOrderId(int orderId, String razorpayOrderId) {
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            Payment payment = session.createQuery("from Payment where orderId = :oid", Payment.class)
                    .setParameter("oid", orderId)
                    .uniqueResult();
            if (payment != null) {
                payment.setRazorpayOrderId(razorpayOrderId);
                payment.setUpdatedAt(new Date());
                session.merge(payment);
            }
            tx.commit();
        }
    }

    private static void clearCheckoutKeyOnFailedInit(int orderId) {
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            Orders order = session.find(Orders.class, orderId, LockModeType.PESSIMISTIC_WRITE);
            if (order != null && order.getOrderStatus() == OrderStatus.CANCELLED) {
                order.setCheckoutKey(null);
                session.merge(order);
            }
            tx.commit();
        } catch (Exception e) {
            LOGGER.warn("Could not clear checkoutKey for failed init order ZB-{}", orderId, e);
        }
    }

    private static void invalidateOrderCaches(int userId) {
        try {
            RedisCacheService.getInstance().delPattern("zingbite:user:orders:" + userId + "*");
            RedisCacheService.getInstance().delPattern("zingbite:restaurant:orders:*");
        } catch (Exception ignored) {}
    }

    private static String buildScopedCheckoutKey(int userId, String requestId) {
        if (requestId == null || requestId.isBlank()) {
            return null;
        }
        String trimmed = requestId.trim();
        if (trimmed.length() > 80) {
            throw new IllegalArgumentException("Checkout requestId is too long");
        }
        return userId + ":" + trimmed;
    }

    private static String resolveDeliveryAddress(String requestedAddress, User dbUser) {
        String address = (requestedAddress != null && !requestedAddress.isBlank())
                ? requestedAddress.trim()
                : (dbUser.getAddress() != null ? dbUser.getAddress().trim() : "");
        if (address.length() > 1000) {
            address = address.substring(0, 1000);
        }
        return address;
    }

    private static String resolveDeliveryPhone(String requestedPhone, User dbUser) {
        String phone = (requestedPhone != null && !requestedPhone.isBlank())
                ? requestedPhone.trim()
                : String.valueOf(dbUser.getPhoneNumber());
        if (phone.length() > 32) {
            phone = phone.substring(0, 32);
        }
        return phone;
    }

    private static double resolveCoordinate(Double requested, Double fallback) {
        if (requested != null) {
            return requested;
        }
        return fallback != null ? fallback : 0.0;
    }

    private static void validateCoordinates(double latitude, double longitude) {
        if (!Double.isFinite(latitude) || latitude < -90.0 || latitude > 90.0
                || !Double.isFinite(longitude) || longitude < -180.0 || longitude > 180.0) {
            throw new IllegalArgumentException("Delivery coordinates are invalid");
        }
    }

    private static String computeFingerprint(
            int userId,
            int restaurantId,
            String paymentMethod,
            String couponCode,
            String deliveryAddress,
            String deliveryPhone,
            double latitude,
            double longitude,
            Map<Integer, Integer> orderedQuantities) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            StringBuilder sb = new StringBuilder();
            sb.append(userId).append('|')
              .append(restaurantId).append('|')
              .append(paymentMethod.toUpperCase(Locale.ROOT)).append('|')
              .append(couponCode == null ? "" : couponCode.trim().toUpperCase(Locale.ROOT)).append('|')
              .append(deliveryAddress).append('|')
              .append(deliveryPhone).append('|')
              .append(String.format(Locale.US, "%.6f,%.6f", latitude, longitude)).append('|');
            for (Map.Entry<Integer, Integer> entry : orderedQuantities.entrySet()) {
                sb.append(entry.getKey()).append(':').append(entry.getValue()).append(',');
            }
            byte[] digest = md.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            throw new IllegalStateException("Could not compute checkout fingerprint", e);
        }
    }

    private static boolean isConstraintViolation(Throwable throwable) {
        Throwable cursor = throwable;
        while (cursor != null) {
            if (cursor instanceof ConstraintViolationException) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    private static String readString(JsonObject obj, String key, String fallback) {
        if (!obj.has(key) || obj.get(key).isJsonNull()) {
            return fallback;
        }
        if (!obj.get(key).isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be a string");
        }
        String value = obj.get(key).getAsString();
        return value != null && !value.isBlank() ? value.trim() : fallback;
    }

    private static Integer readInt(JsonObject obj, String key) {
        if (!obj.has(key) || obj.get(key).isJsonNull()) {
            return null;
        }
        if (!obj.get(key).isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be an integer");
        }
        try {
            return obj.get(key).getAsInt();
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Field '" + key + "' must be an integer", ex);
        }
    }

    private static Double readDouble(JsonObject obj, String key) {
        if (!obj.has(key) || obj.get(key).isJsonNull()) {
            return null;
        }
        if (!obj.get(key).isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be a number");
        }
        try {
            return obj.get(key).getAsDouble();
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Field '" + key + "' must be a number", ex);
        }
    }

    private static final class RawLine {
        final int itemId;
        final int qty;

        RawLine(int itemId, int qty) {
            this.itemId = itemId;
            this.qty = qty;
        }
    }
}
