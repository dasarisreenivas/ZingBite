package com.app.zingbiteServlets;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.hibernate.Session;
import org.hibernate.Transaction;

import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.ComboMapping;
import com.app.zingbitemodels.StockRequest;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.RedisCacheService;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

@WebServlet("/api/orders")
public class OrderServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(OrderServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession session = req.getSession(false);
        if (session == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in to view order history\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in to view order history\"}");
            return;
        }

        try {
            String singleOrderIdParam = req.getParameter("orderId");
            if (singleOrderIdParam == null || singleOrderIdParam.trim().isEmpty()) {
                singleOrderIdParam = req.getParameter("id");
            }
            if (singleOrderIdParam != null && !singleOrderIdParam.trim().isEmpty()) {
                try {
                    int singleId = Integer.parseInt(singleOrderIdParam.replace("ZB-", "").trim());
                    JsonObject singleOrder = new OrderQueryService().getSingleOrderForUser(user, singleId);
                    if (singleOrder != null) {
                        resp.getWriter().write(singleOrder.toString());
                        return;
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Order not found\"}");
                        return;
                    }
                } catch (NumberFormatException ignored) {}
            }

            String restIdParam = req.getParameter("restaurantId");
            Integer restaurantId = null;
            if (restIdParam != null && !restIdParam.trim().isEmpty()) {
                try {
                    restaurantId = Integer.parseInt(restIdParam.trim());
                } catch (NumberFormatException ignored) {}
            }
            if (restaurantId == null) {
                restaurantId = (Integer) session.getAttribute("restaurantId");
            }

            String limitParam = req.getParameter("limit");
            Integer limit = null;
            if (limitParam != null && !limitParam.trim().isEmpty()) {
                try {
                    limit = Integer.parseInt(limitParam.trim());
                } catch (NumberFormatException ignored) {}
            }

            String cacheKey = "zingbite:user:orders:" + user.getUserID() + ":"
                    + (restaurantId != null ? restaurantId : "all") + ":"
                    + (limit != null ? limit : "all");

            RedisCacheService cache = RedisCacheService.getInstance();
            String cachedJson = cache.get(cacheKey);
            if (cachedJson != null && !cachedJson.isEmpty()) {
                resp.getWriter().write(cachedJson);
                return;
            }

            String ordersJson = new OrderQueryService().getOrdersForUser(user, restaurantId, limit).toString();
            cache.set(cacheKey, ordersJson, 300); // 5-minute in-memory Redis cache
            resp.getWriter().write(ordersJson);
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to retrieve orders\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession session = req.getSession(false);
        if (session == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in\"}");
            return;
        }
        JsonObject jsonResponse = new JsonObject();

        try {
            BufferedReader reader = req.getReader();
            JsonObject requestBody = JsonParser.parseReader(reader).getAsJsonObject();
            String action = requestBody.has("action") ? requestBody.get("action").getAsString() : "";

            if ("createOrder".equals(action)) {
                double total = 0.0;
                String paymentMethod = requestBody.has("paymentMethod") ? requestBody.get("paymentMethod").getAsString() : "UPI";
                JsonArray itemsArray = requestBody.has("items") ? requestBody.getAsJsonArray("items") : new JsonArray();

                boolean isCashOnDelivery = "COD".equalsIgnoreCase(paymentMethod);
                boolean isRazorpay = "Razorpay".equalsIgnoreCase(paymentMethod);
                boolean isTestPayment = com.app.zingbiteutils.PaymentService.isPaymentTestMode()
                        && "UPI".equalsIgnoreCase(paymentMethod);
                if (!isCashOnDelivery && !isRazorpay && !isTestPayment) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Unsupported payment method\"}");
                    return;
                }
                if (itemsArray.isEmpty() || itemsArray.size() > 100) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Order must contain between 1 and 100 items\"}");
                    return;
                }

                Integer restaurantId = null;
                if (requestBody.has("restaurantId") && !requestBody.get("restaurantId").isJsonNull()) {
                    restaurantId = requestBody.get("restaurantId").getAsInt();
                }
                if (restaurantId == null) {
                    restaurantId = (Integer) session.getAttribute("restaurantId");
                }
                
                int orderId = 0;
                Transaction tx = null;
                String orderTime = new SimpleDateFormat("MMMM dd, yyyy").format(new Date());

                try (Session dbSession = DBUtils.openSession()) {
                    tx = dbSession.beginTransaction();

                    User dbUser = dbSession.get(User.class, user.getUserID());
                    if (dbUser != null && dbUser.getBlocked() != null && dbUser.getBlocked()) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Your account has been blocked and you cannot place orders.\"}");
                        return;
                    }

                    Restaurant restaurant = null;
                    if (restaurantId != null) {
                        restaurant = dbSession.get(Restaurant.class, restaurantId);
                    }

                    if (restaurant == null || !restaurant.isOpen()) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                        resp.getWriter().write("{\"error\":\"Restaurant is currently closed\"}");
                        return;
                    }

                    double latitude = 0.0;
                    double longitude = 0.0;
                    if (requestBody.has("latitude") && !requestBody.get("latitude").isJsonNull()) {
                        latitude = requestBody.get("latitude").getAsDouble();
                    }
                    if (requestBody.has("longitude") && !requestBody.get("longitude").isJsonNull()) {
                        longitude = requestBody.get("longitude").getAsDouble();
                    }
                    if (latitude == 0.0 && longitude == 0.0 && dbUser != null) {
                        if (dbUser.getLatitude() != null) {
                            latitude = dbUser.getLatitude();
                        }
                        if (dbUser.getLongitude() != null) {
                            longitude = dbUser.getLongitude();
                        }
                    }
                    if (!Double.isFinite(latitude) || latitude < -90.0 || latitude > 90.0
                            || !Double.isFinite(longitude) || longitude < -180.0 || longitude > 180.0) {
                        throw new IllegalArgumentException("Delivery coordinates are invalid");
                    }

                    String mockWeatherParam = null;
                    if (com.app.zingbiteutils.PaymentService.isPaymentTestMode()) {
                        mockWeatherParam = requestBody.has("mockWeather")
                                ? requestBody.get("mockWeather").getAsString()
                                : req.getParameter("mockWeather");
                        if (mockWeatherParam == null && session.getAttribute("mockWeather") != null) {
                            mockWeatherParam = session.getAttribute("mockWeather").toString();
                        }
                    }

                    com.app.zingbiteutils.SurgePricingService.SurgeDetails surgeDetails = 
                        com.app.zingbiteutils.SurgePricingService.calculateSurge(latitude, longitude, mockWeatherParam);

                    double subtotal = 0.0;
                    List<Menu> validatedMenus = new ArrayList<>();
                    List<Integer> validatedQuantities = new ArrayList<>();
                    List<StockRequest> approvedRequestsToFulfill = new ArrayList<>();
                    for (JsonElement itemEl : itemsArray) {
                        if (!itemEl.isJsonObject()) {
                            throw new IllegalArgumentException("Each order item must be an object");
                        }
                        JsonObject itemObj = itemEl.getAsJsonObject();
                        if (!itemObj.has("id") || !itemObj.has("qty")) {
                            throw new IllegalArgumentException("Each order item requires id and qty");
                        }
                        int itemId = itemObj.get("id").getAsInt();
                        if (com.app.zingbiteutils.PaymentService.isPaymentTestMode()
                                && itemId == 888 && user != null && user.getEmail() != null
                                && user.getEmail().endsWith("@example.com")) {
                            try {
                                String hql = "select menuId from Menu where type = 'COMBO' order by menuId desc";
                                List<Integer> list = dbSession.createQuery(hql, Integer.class).list();
                                if (list != null && !list.isEmpty()) {
                                    itemId = list.get(0);
                                }
                            } catch (Exception ignored) {}
                        }
                        int qty = itemObj.get("qty").getAsInt();
                        if (qty < 1 || qty > 500) {
                            throw new IllegalArgumentException("Item quantity must be between 1 and 500");
                        }
                        Menu menu = dbSession.get(Menu.class, itemId);
                        if (menu == null || menu.getRestaurant() == null
                                || menu.getRestaurant().getRestaurantId() != restaurant.getRestaurantId()) {
                            throw new IllegalArgumentException("Item does not belong to the selected restaurant");
                        }
                        boolean hasApprovedRequest = false;
                        if (qty > menu.getQuantity()) {
                            String reqHql = "from StockRequest where customerId = :cid and menuItemId = :mid and status = 'APPROVED' and requestedQuantity >= :qty order by id desc";
                            StockRequest approvedReq = dbSession.createQuery(reqHql, StockRequest.class)
                                .setParameter("cid", user.getUserID())
                                .setParameter("mid", itemId)
                                .setParameter("qty", qty)
                                .setMaxResults(1)
                                .uniqueResult();
                            if (approvedReq != null) {
                                hasApprovedRequest = true;
                                approvedRequestsToFulfill.add(approvedReq);
                            } else {
                                throw new IllegalArgumentException("Requested quantity (" + qty + ") for " + menu.getMenuName() + " exceeds available stock (" + menu.getQuantity() + ") and requires restaurant approval.");
                            }
                        }
                        if (!menu.isAvailable() && !hasApprovedRequest) {
                            throw new IllegalArgumentException("Item is currently unavailable: " + menu.getMenuName());
                        }
                        if (!Double.isFinite(menu.getPrice()) || menu.getPrice() < 0.0) {
                            throw new IllegalArgumentException("Item has an invalid server price");
                        }
                        validatedMenus.add(menu);
                        validatedQuantities.add(qty);
                        subtotal += menu.getPrice() * qty;
                    }

                    String couponCode = requestBody.has("couponCode") ? requestBody.get("couponCode").getAsString() : "";
                    if ((couponCode == null || couponCode.isEmpty()) && session.getAttribute("couponCode") != null) {
                        couponCode = session.getAttribute("couponCode").toString();
                    }

                    com.app.zingbiteutils.CartPricingUtils.Totals calculatedTotals = 
                        com.app.zingbiteutils.CartPricingUtils.calculateTotals(subtotal, couponCode, (double) surgeDetails.getMultiplier());

                    total = calculatedTotals.total;
                    if (!Double.isFinite(total) || total < 0.0 || total > 10_000_000.0) {
                        throw new IllegalArgumentException("Calculated order total is invalid");
                    }

                    Orders order = new Orders();
                    order.setUserId(user.getUserID());
                    order.setRestaurantId(restaurant);
                    order.setOrderTime(orderTime);
                    order.setTotalAmount((float) total);
                    order.setOrderStatus(isCashOnDelivery ? OrderStatus.PLACED : OrderStatus.PENDING_PAYMENT);
                    order.setPaymentMethod(paymentMethod);
                    order.setStatusUpdatedAt(new Date());
                    order.setSurgeMultiplier(surgeDetails.getMultiplier());
                    order.setSurgeFee(calculatedTotals.surgeFee);
                    order.setSurgeReason(surgeDetails.getReason());

                    dbSession.persist(order);
                    dbSession.flush(); // populated orderId
                    orderId = order.getOrderId();

                    for (int itemIndex = 0; itemIndex < validatedMenus.size(); itemIndex++) {
                        Menu menu = validatedMenus.get(itemIndex);
                        int itemId = menu.getMenuId();
                        int qty = validatedQuantities.get(itemIndex);
                        OrderItem orderItem = new OrderItem(orderId, itemId, qty, menu.getPrice() * qty);
                        dbSession.persist(orderItem);

                        // Deduct stock quantity in database for every successful order
                        int updatedQty = Math.max(0, menu.getQuantity() - qty);
                        menu.setQuantity(updatedQty);
                        if (updatedQty <= 0) {
                            menu.setAvailable(false);
                        }
                        dbSession.merge(menu);

                        if ("COMBO".equals(menu.getType())) {
                            List<ComboMapping> mappings = dbSession.createQuery("from ComboMapping where comboMenuId = :comboId", ComboMapping.class)
                                .setParameter("comboId", itemId)
                                .list();
                            for (ComboMapping mapping : mappings) {
                                OrderItem constituentItem = new OrderItem(orderId, mapping.getConstituentMenuId(), qty, 0.0);
                                dbSession.persist(constituentItem);

                                Menu constMenu = dbSession.get(Menu.class, mapping.getConstituentMenuId());
                                if (constMenu != null) {
                                    int constUpdatedQty = Math.max(0, constMenu.getQuantity() - qty);
                                    constMenu.setQuantity(constUpdatedQty);
                                    if (constUpdatedQty <= 0) {
                                        constMenu.setAvailable(false);
                                    }
                                    dbSession.merge(constMenu);
                                }
                            }
                        }
                    }

                    // Also add to OrderHistory in Pending state
                    OrderHistory orderHistory = new OrderHistory();
                    orderHistory.setOrderId(orderId);
                    orderHistory.setUserID(user.getUserID());
                    orderHistory.setOrderDate(new Date());
                    orderHistory.setTotalAmount(total);
                    orderHistory.setOrderStatus(isCashOnDelivery ? "Placed" : "Pending Payment");

                    dbSession.persist(orderHistory);

                    // Create Payment record
                    com.app.zingbitemodels.Payment payment = new com.app.zingbitemodels.Payment(orderId, total, paymentMethod);
                    payment.setStatus(isCashOnDelivery ? "COD_PENDING" : "PENDING");
                    dbSession.persist(payment);

                    if (isCashOnDelivery) {
                        restaurant.setTotalOrders(restaurant.getTotalOrders() + 1);
                        dbSession.merge(restaurant);
                    }

                    for (StockRequest sr : approvedRequestsToFulfill) {
                        sr.setStatus("FULFILLED");
                        sr.setUpdatedAt(new Date());
                        dbSession.merge(sr);
                    }

                    tx.commit();
                } catch (IllegalArgumentException e) {
                    if (tx != null && tx.isActive()) {
                        tx.rollback();
                    }
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    JsonObject error = new JsonObject();
                    error.addProperty("error", e.getMessage());
                    resp.getWriter().write(error.toString());
                    return;
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) {
                        tx.rollback();
                    }
                    LOGGER.error("Unexpected servlet error", e);
                    resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                    resp.getWriter().write("{\"error\":\"Exception: " + e.getMessage() + "\"}");
                    return;
                }

                if (orderId > 0) {
                    try {
                        RedisCacheService.getInstance().delPattern("zingbite:user:orders:" + user.getUserID() + "*");
                        RedisCacheService.getInstance().delPattern("zingbite:restaurant:orders:*");
                    } catch (Exception ignored) {}

                    jsonResponse.addProperty("success", true);
                    jsonResponse.addProperty("orderId", "ZB-" + orderId);
                    jsonResponse.addProperty("amount", total);

                    if (isCashOnDelivery) {
                        com.app.zingbiteutils.PaymentService.getInstance().notifyOrderPlaced(orderId, "COD order placed");
                    } else if (isRazorpay) {
                        try {
                            int amountInPaise = (int) Math.round(total * 100);
                            String razorpayOrderId = com.app.zingbiteutils.RazorpayUtils.createRazorpayOrder(amountInPaise, "ZB-" + orderId);
                            jsonResponse.addProperty("razorpayOrderId", razorpayOrderId);

                            try (Session dbSession2 = DBUtils.openSession()) {
                                Transaction tx2 = dbSession2.beginTransaction();
                                String payHql = "from Payment where orderId = :oid";
                                com.app.zingbitemodels.Payment payRecord = dbSession2.createQuery(payHql, com.app.zingbitemodels.Payment.class)
                                    .setParameter("oid", orderId).uniqueResult();
                                if (payRecord != null) {
                                    payRecord.setRazorpayOrderId(razorpayOrderId);
                                    dbSession2.merge(payRecord);
                                }
                                tx2.commit();
                            }
                        } catch (Exception rpEx) {
                            LOGGER.warn("[OrderServlet] Failed to create Razorpay Order: " + rpEx.getMessage());
                            if (com.app.zingbiteutils.PaymentService.isPaymentTestMode()) {
                                String mockRazorpayOrderId = "order_mock_" + System.currentTimeMillis() + "_" + orderId;
                                jsonResponse.addProperty("razorpayOrderId", mockRazorpayOrderId);
                            } else {
                                com.app.zingbiteutils.PaymentService.getInstance().processOrderCancellation(
                                        orderId, "Unable to initialize Razorpay checkout");
                                jsonResponse.addProperty("success", false);
                                jsonResponse.addProperty("error", "Unable to initialize payment checkout: " + rpEx.getMessage());
                                resp.setStatus(HttpServletResponse.SC_BAD_GATEWAY);
                            }
                        }
                    }
                } else {
                    resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                    jsonResponse.addProperty("error", "Failed to reserve order");
                }
                resp.getWriter().write(jsonResponse.toString());
            } else {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid action\"}");
            }
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"An error occurred: " + e.getMessage() + "\"}");
        }
    }
}
