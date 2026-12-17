package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.util.List;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.persistence.LockModeType;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;

import com.app.zingbitedao.OrdersDAo;
import com.app.zingbitedaoimpl.OrdersDAOImplementation;
import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.GeoUtils;
import com.app.zingbiteutils.RouteOptimizer;
import com.app.zingbiteutils.AuthorizationUtils;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/delivery")
public class DeliveryServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(DeliveryServlet.class);

    private static final long serialVersionUID = 1L;

    private static final int DEFAULT_PAGE_SIZE = 50;
    private static final int MAX_PAGE_SIZE = 200;

    private static final Map<String, VrpPathCacheEntry> vrpPathCache = new ConcurrentHashMap<>();
    private static final long VRP_CACHE_TTL_MS = 30_000;

    private static class VrpPathCacheEntry {
        final JsonObject paths;
        final long timestamp;
        VrpPathCacheEntry(JsonObject paths) {
            this.paths = paths;
            this.timestamp = System.currentTimeMillis();
        }
        boolean isExpired() {
            return System.currentTimeMillis() - timestamp > VRP_CACHE_TTL_MS;
        }
    }

    static void clearVrpPathCache() {
        vrpPathCache.clear();
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession httpSession = req.getSession(false);
        User user = AuthorizationUtils.requireRole(req, "delivery_partner");
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden: Only delivery partners can access this resource.\"}");
            return;
        }

        int page = 1;
        int pageSize = DEFAULT_PAGE_SIZE;
        try {
            if (req.getParameter("page") != null) page = Math.max(1, Integer.parseInt(req.getParameter("page")));
            if (req.getParameter("pageSize") != null) pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Integer.parseInt(req.getParameter("pageSize"))));
        } catch (NumberFormatException ignored) {}

        int offset = (page - 1) * pageSize;

        int riderId = user.getUserID();
        double riderLat = GeoUtils.getRiderLatitude(riderId);
        double riderLon = GeoUtils.getRiderLongitude(riderId);

        JsonArray availableRuns = new JsonArray();
        JsonArray activeDeliveries = new JsonArray();
        JsonArray completedDeliveries = new JsonArray();
        double totalEarnings = 0.0;
        java.util.Map<String, Double> dailyEarningsMap = new java.util.LinkedHashMap<>();
        java.util.Map<String, Double> weeklyEarningsMap = new java.util.LinkedHashMap<>();
        java.text.SimpleDateFormat dayFormatter = new java.text.SimpleDateFormat("yyyy-MM-dd");
        java.text.SimpleDateFormat weekFormatter = new java.text.SimpleDateFormat("yyyy-'W'ww");

        List<JsonObject> availableList = new ArrayList<>();
        List<JsonObject> activeList = new ArrayList<>();

        try (Session hibernateSession = DBUtils.openSession()) {
            String countHql = "select count(o) from Orders o where o.orderStatus != :pendingStatus";
            Query<Long> countQuery = hibernateSession.createQuery(countHql, Long.class);
            countQuery.setParameter("pendingStatus", OrderStatus.PENDING_PAYMENT);
            long totalOrders = countQuery.uniqueResult();

            String hql = "select distinct o from Orders o left join fetch o.restaurantId "
                    + "where o.orderStatus != :pendingStatus order by o.orderId desc";
            Query<Orders> query = hibernateSession.createQuery(hql, Orders.class);
            query.setParameter("pendingStatus", OrderStatus.PENDING_PAYMENT);
            query.setFirstResult(offset);
            query.setMaxResults(pageSize);
            List<Orders> ordersList = query.list();

            Set<Integer> customerIds = new HashSet<>();
            for (Orders order : ordersList) {
                if (order.getRiderId() != null && order.getRiderId() == riderId) {
                    customerIds.add(order.getUserId());
                }
            }
            Map<Integer, User> usersById = new HashMap<>();
            if (!customerIds.isEmpty()) {
                List<User> users = hibernateSession.createQuery("from User where userID in :userIds", User.class)
                    .setParameter("userIds", customerIds)
                    .list();
                for (User row : users) {
                    usersById.put(row.getUserID(), row);
                }
            }

            for (Orders o : ordersList) {
                JsonObject oJson = new JsonObject();
                oJson.addProperty("orderId", o.getOrderId());
                oJson.addProperty("formattedId", "ZB-" + o.getOrderId());
                oJson.addProperty("restaurantName", o.getRestaurantId() != null ? o.getRestaurantId().getRestaurantName() : "ZingBite Hotspot");
                oJson.addProperty("total", o.getTotalAmount());
                oJson.addProperty("status", o.getOrderStatus() != null ? o.getOrderStatus().name() : "PLACED");
                oJson.addProperty("payment", o.getPaymentMethod() != null ? o.getPaymentMethod() : "UPI");

                int rId = o.getRestaurantId() != null ? o.getRestaurantId().getRestaurantId() : 0;
                double restLat = GeoUtils.getRestaurantLatitudeCached(rId);
                double restLon = GeoUtils.getRestaurantLongitudeCached(rId);
                double custLat = 0.0;
                double custLon = 0.0;
                double dist = GeoUtils.haversine(riderLat, riderLon, restLat, restLon);
                oJson.addProperty("distance", Math.round(dist * 10.0) / 10.0);

                oJson.addProperty("restaurantLat", restLat);
                oJson.addProperty("restaurantLon", restLon);
                oJson.addProperty("riderLat", riderLat);
                oJson.addProperty("riderLon", riderLon);

                if (o.getRiderId() == null) {
                    oJson.addProperty("customerAddress", "Details unlock after acceptance");
                    OrderStatus status = o.getOrderStatus();
                    if (status == OrderStatus.PLACED ||
                        status == OrderStatus.PREPARING ||
                        status == OrderStatus.READY_FOR_PICKUP ||
                        status == OrderStatus.OUT_FOR_DELIVERY) {
                        availableList.add(oJson);
                    }
                } else if (o.getRiderId() == riderId) {
                    User customer = usersById.get(o.getUserId());
                    oJson.addProperty("customerId", o.getUserId());
                    oJson.addProperty("customerName", customer != null ? customer.getUserName() : "Customer");
                    oJson.addProperty("customerAddress", o.getDeliveryAddress() != null ? o.getDeliveryAddress() : customer != null ? customer.getAddress() : "");
                    oJson.addProperty("customerPhone", o.getDeliveryPhone() != null ? o.getDeliveryPhone() : customer != null ? String.valueOf(customer.getPhoneNumber()) : "");
                    custLat = o.getDeliveryLatitude() != null ? o.getDeliveryLatitude() : GeoUtils.getUserLatitudeCached(o.getUserId());
                    custLon = o.getDeliveryLongitude() != null ? o.getDeliveryLongitude() : GeoUtils.getUserLongitudeCached(o.getUserId());
                    oJson.addProperty("customerLat", custLat);
                    oJson.addProperty("customerLon", custLon);

                    if (o.getOrderStatus() == OrderStatus.DELIVERED) {
                        double baseFare = 30.0;
                        double distanceKm = GeoUtils.haversine(restLat, restLon, custLat, custLon);
                        double distanceIncentive = Math.round(distanceKm * 10.0 * 10.0) / 10.0; // ₹10 per km
                        double surgeIncentive = 0.0;
                        if (o.getSurgeMultiplier() > 1.0) {
                            surgeIncentive = Math.round((o.getSurgeFee() * 0.5) * 10.0) / 10.0; // 50% of surge fee
                        }
                        double totalCommission = baseFare + distanceIncentive + surgeIncentive;

                        // Detailed commission breakdown
                        JsonObject breakdown = new JsonObject();
                        breakdown.addProperty("baseFare", baseFare);
                        breakdown.addProperty("distanceIncentive", distanceIncentive);
                        breakdown.addProperty("surgeIncentive", surgeIncentive);
                        breakdown.addProperty("totalCommission", totalCommission);
                        oJson.add("payoutBreakdown", breakdown);

                        java.util.Date completedDate = o.getStatusUpdatedAt() != null ? o.getStatusUpdatedAt() : new java.util.Date();
                        String dayStr = dayFormatter.format(completedDate);
                        String weekStr = weekFormatter.format(completedDate);
                        oJson.addProperty("completedAt", dayStr);

                        dailyEarningsMap.put(dayStr, dailyEarningsMap.getOrDefault(dayStr, 0.0) + totalCommission);
                        weeklyEarningsMap.put(weekStr, weeklyEarningsMap.getOrDefault(weekStr, 0.0) + totalCommission);

                        completedDeliveries.add(oJson);
                        totalEarnings += totalCommission;
                    } else {
                        double currentGps = o.getGpsProgress() != null ? o.getGpsProgress() : 0.0;
                        oJson.addProperty("gpsProgress", currentGps);
                        if (o.getGpsCoordinates() != null) {
                            oJson.addProperty("gpsCoordinates", o.getGpsCoordinates());
                        }
                        try {
                            double rLat = riderLat;
                            double rLon = riderLon;
                            if (o.getGpsCoordinates() != null) {
                                String coords = o.getGpsCoordinates();
                                String[] parts = coords.split(",");
                                if (parts.length == 2) {
                                    try {
                                        rLat = Double.parseDouble(parts[0]);
                                        rLon = Double.parseDouble(parts[1]);
                                    } catch (Exception ex) {}
                                }
                            }

                            String cacheKey = rLat + "," + rLon + "," + restLat + "," + restLon + "," + custLat + "," + custLon;
                            VrpPathCacheEntry cached = vrpPathCache.get(cacheKey);
                            if (cached != null && !cached.isExpired()) {
                                oJson.add("pathFM", cached.paths.get("pathFM"));
                                oJson.add("pathLM1", cached.paths.get("pathLM1"));
                            } else {
                                java.util.Map<String, List<com.app.zingbiteutils.VRPRouteOptimizer.Node>> vrpPaths =
                                    com.app.zingbiteutils.VRPRouteOptimizer.getVRPPathsForOrder(
                                        rLat, rLon,
                                        restLat, restLon,
                                        custLat, custLon
                                    );
                                Gson sseGson = new Gson();
                                JsonObject pathCacheObj = new JsonObject();
                                pathCacheObj.add("pathFM", sseGson.toJsonTree(vrpPaths.get("pathFM")));
                                pathCacheObj.add("pathLM1", sseGson.toJsonTree(vrpPaths.get("pathLM1")));
                                if (vrpPathCache.size() > 500) {
                                    vrpPathCache.entrySet().removeIf(entry -> entry.getValue().isExpired());
                                    if (vrpPathCache.size() > 500) {
                                        vrpPathCache.clear();
                                    }
                                }
                                vrpPathCache.put(cacheKey, new VrpPathCacheEntry(pathCacheObj));
                                oJson.add("pathFM", pathCacheObj.get("pathFM"));
                                oJson.add("pathLM1", pathCacheObj.get("pathLM1"));
                            }
                        } catch (Exception ex) {
                            LOGGER.error("Unexpected servlet error", ex);
                        }
                        activeList.add(oJson);
                    }
                }
            }

            availableList.sort((a, b) -> Double.compare(a.get("distance").getAsDouble(), b.get("distance").getAsDouble()));
            for (JsonObject run : availableList) {
                availableRuns.add(run);
            }

            if (activeList.size() > 1) {
                List<RouteOptimizer.Location> locations = new ArrayList<>();
                for (int i = 0; i < activeList.size(); i++) {
                    JsonObject act = activeList.get(i);
                    int oId = act.get("orderId").getAsInt();
                    double cLat = act.get("customerLat").getAsDouble();
                    double cLon = act.get("customerLon").getAsDouble();
                    locations.add(new RouteOptimizer.Location(i, cLat, cLon, act.get("customerName").getAsString()));
                }
                int[] optSequence = RouteOptimizer.optimizeRoute(riderLat, riderLon, locations);
                for (int idx : optSequence) {
                    activeDeliveries.add(activeList.get(idx));
                }
            } else {
                for (JsonObject act : activeList) {
                    activeDeliveries.add(act);
                }
            }

            JsonObject dailyEarningsJson = new JsonObject();
            for (java.util.Map.Entry<String, Double> entry : dailyEarningsMap.entrySet()) {
                dailyEarningsJson.addProperty(entry.getKey(), entry.getValue());
            }

            JsonObject weeklyEarningsJson = new JsonObject();
            for (java.util.Map.Entry<String, Double> entry : weeklyEarningsMap.entrySet()) {
                weeklyEarningsJson.addProperty(entry.getKey(), entry.getValue());
            }

            JsonObject responseJson = new JsonObject();
            responseJson.add("available", availableRuns);
            responseJson.add("active", activeDeliveries);
            responseJson.add("completed", completedDeliveries);
            responseJson.addProperty("totalEarnings", totalEarnings);
            responseJson.addProperty("completedCount", completedDeliveries.size());
            responseJson.add("dailyEarnings", dailyEarningsJson);
            responseJson.add("weeklyEarnings", weeklyEarningsJson);
            responseJson.addProperty("riderLat", riderLat);
            responseJson.addProperty("riderLon", riderLon);
            responseJson.addProperty("totalOrders", totalOrders);
            responseJson.addProperty("page", page);
            responseJson.addProperty("pageSize", pageSize);
            responseJson.addProperty("riderStatus", user.getRiderStatus());

            resp.getWriter().write(responseJson.toString());

        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to fetch delivery orders\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession httpSession = req.getSession(false);
        User user = AuthorizationUtils.requireRole(req, "delivery_partner");
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden: Only delivery partners can perform this action.\"}");
            return;
        }

        try {
            BufferedReader reader = req.getReader();
            JsonElement parsed = JsonParser.parseReader(reader);
            if (parsed == null || !parsed.isJsonObject()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid JSON request body\"}");
                return;
            }
            JsonObject requestBody = parsed.getAsJsonObject();
            String action = requestBody.has("action") && !requestBody.get("action").isJsonNull()
                    ? requestBody.get("action").getAsString() : "";

            if ("updateLocation".equals(action)) {
                if (!requestBody.has("latitude") || requestBody.get("latitude").isJsonNull()
                        || !requestBody.has("longitude") || requestBody.get("longitude").isJsonNull()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Latitude and longitude are required\"}");
                    return;
                }
                double lat = requestBody.get("latitude").getAsDouble();
                double lng = requestBody.get("longitude").getAsDouble();
                if (!isValidCoordinates(lat, lng)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid coordinates\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    Transaction txRider = hibernateSession.beginTransaction();
                    User rider = hibernateSession.get(User.class, user.getUserID());
                    if (rider != null) {
                        rider.setLatitude(lat);
                        rider.setLongitude(lng);
                        hibernateSession.merge(rider);
                    }
                    txRider.commit();
                } catch (Exception ex) {
                    LOGGER.error("Unexpected servlet error", ex);
                }

                user.setLatitude(lat);
                user.setLongitude(lng);
                GeoUtils.updateCachedCoordinates(user.getUserID(), lat, lng);

                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("success", true);
                jsonResponse.addProperty("latitude", lat);
                jsonResponse.addProperty("longitude", lng);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if ("toggleAvailability".equals(action)) {
                String newStatus = "Active";
                try (Session hibernateSession = DBUtils.openSession()) {
                    Transaction txRider = hibernateSession.beginTransaction();
                    User dbUser = hibernateSession.get(User.class, user.getUserID());
                    if (dbUser != null) {
                        String currentStatus = dbUser.getRiderStatus();
                        if ("Active".equalsIgnoreCase(currentStatus)) {
                            newStatus = "Inactive";
                        } else {
                            newStatus = "Active";
                        }
                        dbUser.setRiderStatus(newStatus);
                        hibernateSession.merge(dbUser);
                    }
                    txRider.commit();
                } catch (Exception ex) {
                    LOGGER.error("Unexpected servlet error", ex);
                    resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                    resp.getWriter().write("{\"error\":\"Database error toggling availability\"}");
                    return;
                }

                user.setRiderStatus(newStatus);
                httpSession.setAttribute("loggedInUser", user);

                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("success", true);
                jsonResponse.addProperty("riderStatus", newStatus);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if (!requestBody.has("orderId") || requestBody.get("orderId").isJsonNull()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"orderId is required\"}");
                return;
            }
            int orderId = Integer.parseInt(requestBody.get("orderId").getAsString().replace("ZB-", "").trim());
            if (orderId <= 0) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid orderId\"}");
                return;
            }

            OrdersDAo ordersDAO = new OrdersDAOImplementation();
            Orders order = ordersDAO.getOrdersById(orderId);

            if (order == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                resp.getWriter().write("{\"error\":\"Order not found\"}");
                return;
            }

            Transaction tx = null;

            if ("updateGPS".equals(action)) {
                if (order.getRiderId() == null || order.getRiderId() != user.getUserID()) {
                    resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    resp.getWriter().write("{\"error\":\"Forbidden: You cannot update GPS for another rider's delivery task.\"}");
                    return;
                }

                if (!requestBody.has("progress") || requestBody.get("progress").isJsonNull()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"GPS progress is required\"}");
                    return;
                }
                double progress = requestBody.get("progress").getAsDouble();
                if (!Double.isFinite(progress) || progress < 0.0 || progress > 100.0) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"GPS progress must be between 0 and 100\"}");
                    return;
                }
                order.setGpsProgress(progress);

                String coords = null;
                boolean hasLat = requestBody.has("latitude") && !requestBody.get("latitude").isJsonNull();
                boolean hasLng = requestBody.has("longitude") && !requestBody.get("longitude").isJsonNull();
                if (hasLat != hasLng) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Latitude and longitude must be provided together\"}");
                    return;
                }
                if (hasLat) {
                    double lat = requestBody.get("latitude").getAsDouble();
                    double lng = requestBody.get("longitude").getAsDouble();
                    if (!isValidCoordinates(lat, lng)) {
                        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                        resp.getWriter().write("{\"error\":\"Invalid coordinates\"}");
                        return;
                    }
                    coords = lat + "," + lng;
                    order.setGpsCoordinates(coords);

                    try (Session hibernateSession = DBUtils.openSession()) {
                        Transaction txRider = hibernateSession.beginTransaction();
                        User rider = hibernateSession.get(User.class, user.getUserID());
                        if (rider != null) {
                            rider.setLatitude(lat);
                            rider.setLongitude(lng);
                            hibernateSession.merge(rider);
                        }
                        txRider.commit();
                    } catch (Exception ex) {
                        LOGGER.error("Unexpected servlet error", ex);
                    }
                    GeoUtils.updateCachedCoordinates(user.getUserID(), lat, lng);
                }
                ordersDAO.updateOrders(order);

                JsonObject ssePayload = new JsonObject();
                ssePayload.addProperty("orderId", orderId);
                ssePayload.addProperty("status", order.getOrderStatus() != null ? order.getOrderStatus().name() : "PLACED");
                ssePayload.addProperty("gpsProgress", progress);
                if (coords != null) {
                    ssePayload.addProperty("gpsCoordinates", coords);
                }
                populateVRPPaths(ssePayload, order);
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastUpdate(orderId, ssePayload.toString());
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastOrderUpdate(
                    order,
                    "gps_update",
                    order.getOrderStatus() != null ? order.getOrderStatus().name() : "PLACED",
                    user.getUserID(),
                    "delivery_partner",
                    "GPS coordinates updated"
                );

                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("success", true);
                populateVRPPaths(jsonResponse, order);
                resp.getWriter().write(jsonResponse.toString());
                return;

            } else if ("acceptOrder".equals(action)) {
                OrderStatus currentStatus;
                String nextStatus;
                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Orders lockedOrder = hibernateSession.find(
                            Orders.class, orderId, LockModeType.PESSIMISTIC_WRITE);
                    if (lockedOrder == null) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Order not found\"}");
                        return;
                    }
                    if (lockedOrder.getRiderId() != null) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_CONFLICT);
                        resp.getWriter().write("{\"error\":\"Order already claimed by another rider.\"}");
                        return;
                    }

                    currentStatus = lockedOrder.getOrderStatus() != null
                            ? lockedOrder.getOrderStatus()
                            : OrderStatus.PLACED;
                    if (currentStatus != OrderStatus.PLACED
                            && currentStatus != OrderStatus.PREPARING
                            && currentStatus != OrderStatus.READY_FOR_PICKUP) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                        resp.getWriter().write("{\"error\":\"Order is not available for acceptance\"}");
                        return;
                    }

                    lockedOrder.setRiderId(user.getUserID());
                    if (currentStatus == OrderStatus.PLACED) {
                        lockedOrder.setOrderStatus(OrderStatus.ACCEPTED);
                        lockedOrder.setStatusUpdatedAt(new java.util.Date());
                    }
                    nextStatus = lockedOrder.getOrderStatus().name();
                    hibernateSession.merge(lockedOrder);
                    tx.commit();
                    order = lockedOrder;
                } catch (Exception ex) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw ex;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    User customer = hibernateSession.get(User.class, order.getUserId());
                    if (customer != null) {
                        com.app.zingbiteutils.EmailService.sendEmailAsync(
                            customer.getUserID(),
                            customer.getEmail(),
                            "Delivery Partner Assigned - ZB-" + orderId,
                            com.app.zingbiteutils.EmailTemplates.riderAssigned(customer.getUserName(), orderId, user.getUserName())
                        );
                    }
                } catch (Exception ex) {
                    LOGGER.error("Unexpected servlet error", ex);
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    String hql = "from OrderHistory where orderId = :orderId";
                    Query<OrderHistory> query = hibernateSession.createQuery(hql, OrderHistory.class);
                    query.setParameter("orderId", orderId);
                    OrderHistory oh = query.uniqueResult();
                    if (oh != null) {
                        oh.setOrderStatus(nextStatus);
                        hibernateSession.merge(oh);
                    }
                    tx.commit();
                } catch (Exception ex) {
                    if (tx != null) tx.rollback();
                    LOGGER.error("Unexpected servlet error", ex);
                }

                // Broadcast SSE & Log Status
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastOrderUpdate(
                    order,
                    "rider_accepted",
                    currentStatus.name(),
                    user.getUserID(),
                    "delivery_partner",
                    "Order accepted by rider: " + user.getUserName()
                );

                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("success", true);
                jsonResponse.addProperty("status", nextStatus);
                resp.getWriter().write(jsonResponse.toString());

            } else {
                if (!requestBody.has("status") || requestBody.get("status").isJsonNull()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Status is required\"}");
                    return;
                }

                String statusInput = requestBody.get("status").getAsString().trim();
                OrderStatus targetStatus = OrderStatus.parse(statusInput);
                OrderStatus currentStatus;
                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Orders lockedOrder = hibernateSession.find(
                            Orders.class, orderId, LockModeType.PESSIMISTIC_WRITE);
                    if (lockedOrder == null) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Order not found\"}");
                        return;
                    }
                    if (lockedOrder.getRiderId() == null || lockedOrder.getRiderId() != user.getUserID()) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Forbidden: You cannot modify another rider's delivery task.\"}");
                        return;
                    }

                    currentStatus = lockedOrder.getOrderStatus() != null ? lockedOrder.getOrderStatus() : OrderStatus.PLACED;
                    if (!com.app.zingbiteutils.OrderWorkflow.deliveryCanTransition(currentStatus, targetStatus)) {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                        resp.getWriter().write("{\"error\":\"Invalid status transition from " + currentStatus + " to " + targetStatus + "\"}");
                        return;
                    }
                    lockedOrder.setOrderStatus(targetStatus);
                    lockedOrder.setStatusUpdatedAt(new java.util.Date());
                    if (targetStatus == OrderStatus.DELIVERED) {
                        lockedOrder.setGpsProgress(100.0);
                        lockedOrder.setGpsCoordinates(null);
                    }
                    hibernateSession.merge(lockedOrder);
                    tx.commit();
                    order = lockedOrder;
                } catch (Exception ex) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw ex;
                }

                String canonicalStatus = targetStatus.name();

                if (targetStatus == OrderStatus.DELIVERED) {

                    try (Session hibernateSession = DBUtils.openSession()) {
                        User customer = hibernateSession.get(User.class, order.getUserId());
                        if (customer != null) {
                            String itemsSummary = "Order items";
                            try (Session itemSession = DBUtils.openSession()) {
                                String itemHql = "from OrderItem where orderId = :orderId";
                                Query<OrderItem> itemQuery = itemSession.createQuery(itemHql, OrderItem.class);
                                itemQuery.setParameter("orderId", orderId);
                                List<OrderItem> orderItems = itemQuery.list();
                                if (!orderItems.isEmpty()) {
                                    StringBuilder sb = new StringBuilder();
                                    for (int i = 0; i < orderItems.size(); i++) {
                                        OrderItem oi = orderItems.get(i);
                                        if (i > 0) sb.append(", ");
                                        sb.append(oi.getQuantity()).append("x &ndash; &#8377;").append(String.format("%.2f", oi.getSubTotal()));
                                    }
                                    itemsSummary = sb.toString();
                                }
                            } catch (Exception itemEx) {
                                LOGGER.error("Unexpected servlet error", itemEx);
                            }
                            String restName = order.getRestaurantId() != null ? order.getRestaurantId().getRestaurantName() : "ZingBite";
                            com.app.zingbiteutils.EmailService.sendEmailAsync(
                                customer.getUserID(),
                                customer.getEmail(),
                                "Order ZB-" + orderId + " Delivered!",
                                com.app.zingbiteutils.EmailTemplates.delivered(customer.getUserName(), orderId, restName, order.getTotalAmount(), itemsSummary)
                            );
                        }
                    } catch (Exception ex) {
                        LOGGER.error("Unexpected servlet error", ex);
                    }
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    String hql = "from OrderHistory where orderId = :orderId";
                    Query<OrderHistory> query = hibernateSession.createQuery(hql, OrderHistory.class);
                    query.setParameter("orderId", orderId);
                    OrderHistory oh = query.uniqueResult();
                    if (oh != null) {
                        oh.setOrderStatus(canonicalStatus);
                        hibernateSession.merge(oh);
                    }
                    tx.commit();
                } catch (Exception ex) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    LOGGER.error("Unexpected servlet error", ex);
                }

                // Broadcast SSE & Log Status
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastOrderUpdate(
                    order,
                    "status_update",
                    currentStatus.name(),
                    user.getUserID(),
                    "delivery_partner",
                    "Status updated by rider: " + user.getUserName()
                );

                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("success", true);
                jsonResponse.addProperty("status", canonicalStatus);
                resp.getWriter().write(jsonResponse.toString());
            }

        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException | IllegalArgumentException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid delivery request\"}");
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to update delivery order\"}");
        }
    }

    private boolean isValidCoordinates(double latitude, double longitude) {
        return Double.isFinite(latitude) && latitude >= -90.0 && latitude <= 90.0
                && Double.isFinite(longitude) && longitude >= -180.0 && longitude <= 180.0;
    }

    private void populateVRPPaths(JsonObject ssePayload, Orders order) {
        try {
            int orderId = order.getOrderId();
            int restId = order.getRestaurantId() != null ? order.getRestaurantId().getRestaurantId() : 0;
            double restLat = GeoUtils.getRestaurantLatitudeCached(restId);
            double restLon = GeoUtils.getRestaurantLongitudeCached(restId);
            double custLat = order.getDeliveryLatitude() != null ? order.getDeliveryLatitude() : GeoUtils.getUserLatitudeCached(order.getUserId());
            double custLon = order.getDeliveryLongitude() != null ? order.getDeliveryLongitude() : GeoUtils.getUserLongitudeCached(order.getUserId());

            int riderId = order.getRiderId() != null ? order.getRiderId() : 0;
            double rLat = GeoUtils.getRiderLatitudeCached(riderId);
            double rLon = GeoUtils.getRiderLongitudeCached(riderId);

            if (order.getGpsCoordinates() != null) {
                String coords = order.getGpsCoordinates();
                String[] parts = coords.split(",");
                if (parts.length == 2) {
                    try {
                        rLat = Double.parseDouble(parts[0]);
                        rLon = Double.parseDouble(parts[1]);
                    } catch (Exception ex) {}
                }
            }

            java.util.Map<String, List<com.app.zingbiteutils.VRPRouteOptimizer.Node>> vrpPaths =
                com.app.zingbiteutils.VRPRouteOptimizer.getVRPPathsForOrder(
                    rLat, rLon,
                    restLat, restLon,
                    custLat, custLon
                );

            Gson sseGson = new Gson();
            ssePayload.add("pathFM", sseGson.toJsonTree(vrpPaths.get("pathFM")));
            ssePayload.add("pathLM1", sseGson.toJsonTree(vrpPaths.get("pathLM1")));

            ssePayload.addProperty("restaurantLat", restLat);
            ssePayload.addProperty("restaurantLon", restLon);
            ssePayload.addProperty("customerLat", custLat);
            ssePayload.addProperty("customerLon", custLon);
            ssePayload.addProperty("riderLat", rLat);
            ssePayload.addProperty("riderLon", rLon);
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
        }
    }

    private void broadcastTopicUpdates(Orders order, String eventType) {
        try {
            JsonObject msg = new JsonObject();
            msg.addProperty("event", eventType);
            msg.addProperty("orderId", order.getOrderId());
            msg.addProperty("status", order.getOrderStatus() != null ? order.getOrderStatus().name() : "PLACED");
            if (order.getGpsProgress() != null) {
                msg.addProperty("gpsProgress", order.getGpsProgress());
            }

            com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:user_orders:" + order.getUserId(), msg.toString());

            if (order.getRestaurantId() != null) {
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:restaurant_orders:" + order.getRestaurantId().getRestaurantId(), msg.toString());
            }

            if (order.getRiderId() != null) {
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:rider_orders:" + order.getRiderId(), msg.toString());
            }

            if ("acceptOrder".equals(eventType) || "status_update".equals(eventType)) {
                com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:rider_orders", msg.toString());
            }
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
        }
    }
}
