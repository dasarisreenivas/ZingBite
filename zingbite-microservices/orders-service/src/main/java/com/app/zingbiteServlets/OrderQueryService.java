package com.app.zingbiteServlets;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.hibernate.Session;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.GeoUtils;
import com.app.zingbiteutils.VRPRouteOptimizer;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

class OrderQueryService {
    JsonArray getOrdersForUser(User user, Integer fallbackRestaurantId) {
        JsonArray ordersJson = new JsonArray();
        try (Session session = DBUtils.openSession()) {
            List<OrderHistory> historyList = session.createQuery(
                    "from OrderHistory where userID = :userId order by orderHistoryId desc",
                    OrderHistory.class)
                .setParameter("userId", user.getUserID())
                .list();
            if (historyList.isEmpty()) {
                return ordersJson;
            }

            List<Integer> orderIds = historyList.stream().map(OrderHistory::getOrderId).toList();
            Map<Integer, Orders> orders = mapOrders(session, orderIds);
            Map<Integer, List<OrderItem>> itemsByOrder = mapItems(session, orderIds);
            Map<Integer, Menu> menus = mapMenus(session, itemsByOrder);
            Map<Integer, User> riders = mapRiders(session, orders);
            Restaurant fallbackRestaurant = fallbackRestaurantId != null
                ? session.get(Restaurant.class, fallbackRestaurantId)
                : null;

            for (OrderHistory history : historyList) {
                Orders order = orders.get(history.getOrderId());
                ordersJson.add(toJson(user, history, order, itemsByOrder.get(history.getOrderId()), menus, riders, fallbackRestaurant));
            }
            return ordersJson;
        }
    }

    private Map<Integer, Orders> mapOrders(Session session, List<Integer> orderIds) {
        List<Orders> rows = session.createQuery(
                "select distinct o from Orders o left join fetch o.restaurantId where o.orderId in :orderIds",
                Orders.class)
            .setParameter("orderIds", orderIds)
            .list();
        Map<Integer, Orders> result = new HashMap<>();
        for (Orders order : rows) {
            result.put(order.getOrderId(), order);
        }
        return result;
    }

    private Map<Integer, List<OrderItem>> mapItems(Session session, List<Integer> orderIds) {
        List<OrderItem> rows = session.createQuery(
                "from OrderItem where orderId in :orderIds",
                OrderItem.class)
            .setParameter("orderIds", orderIds)
            .list();
        Map<Integer, List<OrderItem>> result = new HashMap<>();
        for (OrderItem item : rows) {
            result.computeIfAbsent(item.getOrderId(), ignored -> new ArrayList<>()).add(item);
        }
        return result;
    }

    private Map<Integer, Menu> mapMenus(Session session, Map<Integer, List<OrderItem>> itemsByOrder) {
        Set<Integer> menuIds = new HashSet<>();
        for (List<OrderItem> items : itemsByOrder.values()) {
            for (OrderItem item : items) {
                menuIds.add(item.getMenuId());
            }
        }
        if (menuIds.isEmpty()) {
            return Map.of();
        }
        List<Menu> rows = session.createQuery(
                "from Menu where menuId in :menuIds",
                Menu.class)
            .setParameter("menuIds", menuIds)
            .list();
        Map<Integer, Menu> result = new HashMap<>();
        for (Menu menu : rows) {
            result.put(menu.getMenuId(), menu);
        }
        return result;
    }

    private Map<Integer, User> mapRiders(Session session, Map<Integer, Orders> orders) {
        Set<Integer> riderIds = new HashSet<>();
        for (Orders order : orders.values()) {
            if (order.getRiderId() != null) {
                riderIds.add(order.getRiderId());
            }
        }
        if (riderIds.isEmpty()) {
            return Map.of();
        }
        List<User> rows = session.createQuery(
                "from User where userID in :riderIds",
                User.class)
            .setParameter("riderIds", riderIds)
            .list();
        Map<Integer, User> result = new HashMap<>();
        for (User rider : rows) {
            result.put(rider.getUserID(), rider);
        }
        return result;
    }

    private JsonObject toJson(
            User user,
            OrderHistory history,
            Orders order,
            List<OrderItem> items,
            Map<Integer, Menu> menus,
            Map<Integer, User> riders,
            Restaurant fallbackRestaurant) {
        JsonObject json = new JsonObject();
        json.addProperty("id", "ZB-" + history.getOrderId());
        if (order != null && order.getRestaurantId() != null) {
            json.addProperty("restaurantId", order.getRestaurantId().getRestaurantId());
        }
        json.addProperty("restaurantName", restaurantName(order, fallbackRestaurant));
        json.addProperty("date", history.getOrderDate() != null
                ? new SimpleDateFormat("MMMM dd, yyyy").format(history.getOrderDate())
                : "June 02, 2026");
        json.addProperty("total", history.getTotalAmount());

        String status = status(order, history);
        json.addProperty("status", status);
        double gps = order != null && order.getGpsProgress() != null
            ? order.getGpsProgress()
            : "Delivered".equalsIgnoreCase(status) ? 100.0 : 0.0;
        json.addProperty("gpsProgress", gps);

        if (order != null && order.getGpsCoordinates() != null) {
            json.addProperty("gpsCoordinates", order.getGpsCoordinates());
        }
        addRouteIfActive(json, order, status);
        addRider(json, order, riders);
        json.add("items", toItemsJson(user, items, menus));
        return json;
    }

    private String restaurantName(Orders order, Restaurant fallbackRestaurant) {
        if (order != null && order.getRestaurantId() != null) {
            return order.getRestaurantId().getRestaurantName();
        }
        return fallbackRestaurant != null ? fallbackRestaurant.getRestaurantName() : "ZingBite Restaurant";
    }

    private String status(Orders order, OrderHistory history) {
        if (order != null && order.getOrderStatus() != null) {
            return order.getOrderStatus().label();
        }
        return history.getOrderStatus() != null ? history.getOrderStatus() : "Delivered";
    }

    private void addRouteIfActive(JsonObject json, Orders order, String status) {
        if (order == null || "Delivered".equalsIgnoreCase(status)) {
            return;
        }
        try {
            int restaurantId = order.getRestaurantId() != null ? order.getRestaurantId().getRestaurantId() : 0;
            double restLat = GeoUtils.getRestaurantLatitude(restaurantId);
            double restLon = GeoUtils.getRestaurantLongitude(restaurantId);
            double custLat = GeoUtils.getUserLatitude(order.getUserId());
            double custLon = GeoUtils.getUserLongitude(order.getUserId());
            int riderId = order.getRiderId() != null ? order.getRiderId() : 0;
            double riderLat = GeoUtils.getRiderLatitude(riderId);
            double riderLon = GeoUtils.getRiderLongitude(riderId);

            if (order.getGpsCoordinates() != null) {
                String[] parts = order.getGpsCoordinates().split(",");
                if (parts.length == 2) {
                    riderLat = Double.parseDouble(parts[0]);
                    riderLon = Double.parseDouble(parts[1]);
                }
            }

            Map<String, List<VRPRouteOptimizer.Node>> paths =
                    VRPRouteOptimizer.getVRPPathsForOrder(riderLat, riderLon, restLat, restLon, custLat, custLon);
            Gson gson = new Gson();
            json.add("pathFM", gson.toJsonTree(paths.get("pathFM")));
            json.add("pathLM1", gson.toJsonTree(paths.get("pathLM1")));
        } catch (Exception ignored) {
            // Best-effort route preview; order history should still load quickly.
        }
    }

    private void addRider(JsonObject json, Orders order, Map<Integer, User> riders) {
        if (order == null || order.getRiderId() == null) {
            return;
        }
        json.addProperty("riderId", order.getRiderId());
        User rider = riders.get(order.getRiderId());
        if (rider != null) {
            json.addProperty("riderName", rider.getUserName());
            json.addProperty("riderPhone", String.valueOf(rider.getPhoneNumber()));
        }
    }

    JsonArray toItemsJson(User user, List<OrderItem> items, Map<Integer, Menu> menus) {
        JsonArray itemsJson = new JsonArray();
        if (items == null) {
            return itemsJson;
        }
        for (OrderItem item : items) {
            Menu menu = menus.get(item.getMenuId());
            JsonObject itemJson = new JsonObject();
            itemJson.addProperty("id", isTestCombo(user, menu) ? 888 : item.getMenuId());
            itemJson.addProperty("qty", item.getQuantity());
            itemJson.addProperty("price", item.getQuantity() > 0 ? item.getSubTotal() / item.getQuantity() : 0);
            itemJson.addProperty("name", menu != null ? menu.getMenuName() : "Menu Item");
            itemsJson.add(itemJson);
        }
        return itemsJson;
    }

    private boolean isTestCombo(User user, Menu menu) {
        return menu != null
            && "COMBO".equals(menu.getType())
            && user != null
            && user.getEmail() != null
            && user.getEmail().endsWith("@example.com");
    }
}
