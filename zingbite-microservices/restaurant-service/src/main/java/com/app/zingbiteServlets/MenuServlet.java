package com.app.zingbiteServlets;

import java.io.IOException;
import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.GeoUtils;
import com.app.zingbiteutils.LRUCache;
import com.app.zingbiteutils.FuzzySearch;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import org.hibernate.Session;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@WebServlet("/api/menu")
public class MenuServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;

    // Cache to hold the full menu JSON string for each restaurant ID (10s TTL, 30s Stale Window)
    public static final LRUCache<Integer, String> menuCache = new LRUCache<>(50, 10 * 1000, 30 * 1000);
    public static final LRUCache<String, String> categoryMenuCache = new LRUCache<>(100, 10 * 1000, 30 * 1000);

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {

        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        Gson gson = new Gson();

        String restaurantIdParam = request.getParameter("restaurantId");
        String restaurantName = request.getParameter("restaurantName");
        String searchQuery = request.getParameter("search");
        String categoryQuery = request.getParameter("category");
        
        if (restaurantIdParam != null) {
            try {
                int restaurantId = Integer.parseInt(restaurantIdParam);
                String cachedData = menuCache.get(restaurantId, id -> loadRestaurantMenuJson(id, gson));
                JsonArray menuList = JsonParser.parseString(cachedData).getAsJsonArray();
                addRequestDistances(menuList, request);

                // If search query is present, apply Levenshtein fuzzy search matching
                if (searchQuery != null && !searchQuery.trim().isEmpty()) {
                    JsonArray filteredList = new JsonArray();
                    for (JsonElement element : menuList) {
                        JsonObject item = element.getAsJsonObject();
                        String menuName = getString(item, "menuName");
                        String description = getString(item, "description");
                        if (FuzzySearch.containsFuzzy(menuName, searchQuery) ||
                            FuzzySearch.containsFuzzy(description, searchQuery)) {
                            filteredList.add(item);
                        }
                    }
                    menuList = filteredList;
                }
                
                if (restaurantName != null) {
                    JsonObject jsonResponse = new JsonObject();
                    jsonResponse.addProperty("restaurantName", restaurantName);
                    jsonResponse.add("menuList", menuList);
                    response.getWriter().write(jsonResponse.toString());
                } else {
                    response.getWriter().write(menuList.toString());
                }
                
            } catch (NumberFormatException e) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                JsonObject jsonResponse = new JsonObject();
                jsonResponse.addProperty("error", "Invalid restaurant ID");
                response.getWriter().write(jsonResponse.toString());
            }
        } else if (hasText(categoryQuery) || hasText(searchQuery)) {
            String query = hasText(categoryQuery) ? categoryQuery.trim() : searchQuery.trim();
            String cacheKey = normalizeCategory(query);
            String cachedMenuItems = categoryMenuCache.get(cacheKey, key -> loadCategoryMenuJson(key, gson));
            JsonArray filteredList = JsonParser.parseString(cachedMenuItems).getAsJsonArray();
            addRequestDistances(filteredList, request);

            JsonObject jsonResponse = new JsonObject();
            jsonResponse.addProperty("category", query);
            jsonResponse.addProperty("resultCount", filteredList.size());
            jsonResponse.add("menuList", filteredList);
            response.getWriter().write(jsonResponse.toString());
        } else {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            JsonObject jsonResponse = new JsonObject();
            jsonResponse.addProperty("error", "Missing restaurant ID");
            response.getWriter().write(jsonResponse.toString());
        }
    }

    @Override
    public void destroy() {
        if (menuCache != null) {
            menuCache.shutdown();
        }
        if (categoryMenuCache != null) {
            categoryMenuCache.shutdown();
        }
        super.destroy();
    }

    private String loadRestaurantMenuJson(int restaurantId, Gson gson) {
        try (Session hibernateSession = DBUtils.openSession()) {
            List<Menu> menuList = hibernateSession.createQuery(
                    "select distinct m from Menu m join fetch m.restaurant where m.restaurant.restaurantId = :restaurantId",
                    Menu.class)
                .setParameter("restaurantId", restaurantId)
                .list();
            hydrateComboConstituents(hibernateSession, menuList);
            Map<Integer, Long> orderCounts = loadOrderCounts(hibernateSession, menuList);
            return gson.toJson(toMenuJsonArray(
                    menuList,
                    orderCounts,
                    buildRecommendedRanks(menuList, orderCounts),
                    buildPriceMap(menuList)));
        }
    }

    private String loadCategoryMenuJson(String normalizedQuery, Gson gson) {
        try (Session hibernateSession = DBUtils.openSession()) {
            List<Menu> allMenuItems = hibernateSession.createQuery(
                    "select distinct m from Menu m join fetch m.restaurant",
                    Menu.class)
                .list();
            hydrateComboConstituents(hibernateSession, allMenuItems);

            List<Menu> filteredMenuItems = new ArrayList<>();
            for (Menu item : allMenuItems) {
                if (item != null && item.isAvailable() && matchesCategory(item, normalizedQuery)) {
                    filteredMenuItems.add(item);
                }
            }
            Map<Integer, Long> orderCounts = loadOrderCounts(hibernateSession, filteredMenuItems);
            return gson.toJson(toMenuJsonArray(
                    filteredMenuItems,
                    orderCounts,
                    buildRecommendedRanks(filteredMenuItems, orderCounts),
                    buildPriceMap(allMenuItems)));
        }
    }

    private Map<Integer, Long> loadOrderCounts(Session hibernateSession, List<Menu> menuList) {
        Map<Integer, Long> orderCounts = new HashMap<>();
        List<Integer> menuIds = new ArrayList<>();
        for (Menu item : menuList) {
            menuIds.add(item.getMenuId());
            orderCounts.put(item.getMenuId(), 0L);
        }
        if (menuIds.isEmpty()) return orderCounts;

        List<Object[]> rows = hibernateSession.createQuery(
                "select oi.menuId, sum(oi.quantity) from OrderItem oi "
                    + "where oi.menuId in :menuIds and oi.orderId in ("
                    + "select o.orderId from Orders o where o.orderStatus <> :pending and o.orderStatus <> :cancelled) "
                    + "group by oi.menuId",
                Object[].class)
            .setParameter("menuIds", menuIds)
            .setParameter("pending", OrderStatus.PENDING_PAYMENT)
            .setParameter("cancelled", OrderStatus.CANCELLED)
            .list();

        for (Object[] row : rows) {
            orderCounts.put(((Number) row[0]).intValue(), ((Number) row[1]).longValue());
        }
        return orderCounts;
    }

    static Map<Integer, Integer> buildRecommendedRanks(List<Menu> menuList, Map<Integer, Long> orderCounts) {
        List<Menu> ranked = new ArrayList<>(menuList);
        ranked.sort(Comparator
            .comparingLong((Menu item) -> orderCounts.getOrDefault(item.getMenuId(), 0L)).reversed()
            .thenComparing(Comparator.comparingDouble(
                    (Menu item) -> item.getRestaurant() != null ? item.getRestaurant().getRating() : 0).reversed())
            .thenComparingInt(Menu::getMenuId));

        Map<Integer, Integer> ranks = new HashMap<>();
        for (int index = 0; index < ranked.size(); index++) {
            ranks.put(ranked.get(index).getMenuId(), index + 1);
        }
        return ranks;
    }

    private Map<Integer, Double> buildPriceMap(List<Menu> menuList) {
        Map<Integer, Double> prices = new HashMap<>();
        for (Menu item : menuList) prices.put(item.getMenuId(), item.getPrice());
        return prices;
    }

    private void hydrateComboConstituents(Session hibernateSession, List<Menu> menuList) {
        List<Integer> comboIds = new ArrayList<>();
        for (Menu item : menuList) {
            if (item != null && "COMBO".equals(item.getType())) {
                comboIds.add(item.getMenuId());
            }
        }
        if (comboIds.isEmpty()) {
            return;
        }

        List<Object[]> rows = hibernateSession.createQuery(
                "select comboMenuId, constituentMenuId from ComboMapping where comboMenuId in :comboIds",
                Object[].class)
            .setParameter("comboIds", comboIds)
            .list();
        applyComboConstituents(menuList, rows);
    }

    static void applyComboConstituents(List<Menu> menuList, List<Object[]> rows) {
        Map<Integer, List<Integer>> byComboId = new HashMap<>();
        for (Object[] row : rows) {
            int comboId = ((Number) row[0]).intValue();
            int constituentId = ((Number) row[1]).intValue();
            byComboId.computeIfAbsent(comboId, key -> new ArrayList<>()).add(constituentId);
        }
        for (Menu item : menuList) {
            if (item != null && "COMBO".equals(item.getType())) {
                item.setConstituentItems(byComboId.getOrDefault(item.getMenuId(), new ArrayList<>()));
            }
        }
    }

    private JsonArray toMenuJsonArray(
            List<Menu> menuList,
            Map<Integer, Long> orderCounts,
            Map<Integer, Integer> recommendedRanks,
            Map<Integer, Double> prices) {
        JsonArray menuArray = new JsonArray();
        long maxOrderCount = orderCounts.values().stream().mapToLong(Long::longValue).max().orElse(0L);
        for (Menu item : menuList) {
            menuArray.add(toMenuJson(item, orderCounts, recommendedRanks, prices, maxOrderCount));
        }
        return menuArray;
    }

    static JsonObject toMenuJson(
            Menu item,
            Map<Integer, Long> orderCounts,
            Map<Integer, Integer> recommendedRanks,
            Map<Integer, Double> prices,
            long maxOrderCount) {
        JsonObject json = new JsonObject();
        long orderCount = orderCounts.getOrDefault(item.getMenuId(), 0L);
        json.addProperty("menuId", item.getMenuId());
        json.addProperty("menuName", item.getMenuName());
        json.addProperty("price", item.getPrice());
        json.addProperty("description", item.getDescription());
        json.addProperty("isAvailable", item.isAvailable() && item.getQuantity() > 0);
        json.addProperty("quantity", item.getQuantity());
        json.addProperty("serves", item.getServes());
        json.addProperty("imagePath", item.getImagePath());
        json.addProperty("type", item.getType());
        json.addProperty("itemType", item.getItemType());
        json.addProperty("foodType", item.getFoodType());
        json.addProperty("deliveryTime", item.getPreparationTime());
        json.addProperty("orderCount", orderCount);
        json.addProperty("popularity", maxOrderCount > 0 ? Math.round(orderCount * 100.0 / maxOrderCount) : 0);
        json.addProperty("recommendedRank", recommendedRanks.getOrDefault(item.getMenuId(), item.getMenuId()));
        json.addProperty("discount", calculateComboDiscount(item, prices));
        if (item.getCreatedAt() != null) json.addProperty("createdAt", item.getCreatedAt().toInstant().toString());
        json.add("constituentItems", new Gson().toJsonTree(item.getConstituentItems()));

        Restaurant restaurant = item.getRestaurant();
        if (restaurant != null) {
            JsonObject restaurantJson = new JsonObject();
            restaurantJson.addProperty("restaurantId", restaurant.getRestaurantId());
            restaurantJson.addProperty("restaurantName", restaurant.getRestaurantName());
            restaurantJson.addProperty("deliveryTime", restaurant.getDeliveryTime());
            restaurantJson.addProperty("cusineType", restaurant.getCusineType());
            restaurantJson.addProperty("address", restaurant.getAddress());
            restaurantJson.addProperty("rating", restaurant.getRating());
            json.addProperty("rating", restaurant.getRating());
            restaurantJson.addProperty("isActive", restaurant.isActive());
            restaurantJson.addProperty("isOpen", restaurant.isOpen());
            restaurantJson.addProperty("imagePath", restaurant.getImagePath());
            if (restaurant.getLatitude() != null) restaurantJson.addProperty("latitude", restaurant.getLatitude());
            if (restaurant.getLongitude() != null) restaurantJson.addProperty("longitude", restaurant.getLongitude());
            json.add("restaurant", restaurantJson);
        }

        return json;
    }

    static double calculateComboDiscount(Menu item, Map<Integer, Double> prices) {
        if (item == null || !"COMBO".equals(item.getItemType())
                || item.getConstituentItems() == null || item.getConstituentItems().isEmpty()) {
            return 0;
        }
        double regularPrice = item.getConstituentItems().stream()
            .mapToDouble(menuId -> prices.getOrDefault(menuId, 0.0))
            .sum();
        if (regularPrice <= item.getPrice() || regularPrice <= 0) return 0;
        return Math.round((regularPrice - item.getPrice()) * 1000.0 / regularPrice) / 10.0;
    }

    private void addRequestDistances(JsonArray menuList, HttpServletRequest request) {
        Double customerLat = parseCoordinate(request.getParameter("lat"), -90, 90);
        Double customerLng = parseCoordinate(request.getParameter("lng"), -180, 180);
        if (customerLat == null || customerLng == null) {
            var session = request.getSession(false);
            User user = session != null && session.getAttribute("loggedInUser") instanceof User loggedInUser
                    ? loggedInUser
                    : null;
            if (user != null) {
                customerLat = user.getLatitude();
                customerLng = user.getLongitude();
            }
        }

        for (JsonElement element : menuList) {
            JsonObject item = element.getAsJsonObject();
            JsonObject restaurant = item.has("restaurant") && item.get("restaurant").isJsonObject()
                    ? item.getAsJsonObject("restaurant")
                    : null;
            if (restaurant == null || !restaurant.has("latitude") || !restaurant.has("longitude")) continue;
            double restaurantLat = restaurant.get("latitude").getAsDouble();
            double restaurantLng = restaurant.get("longitude").getAsDouble();
            double distance = customerLat != null && customerLng != null
                    ? GeoUtils.haversine(customerLat, customerLng, restaurantLat, restaurantLng)
                    : GeoUtils.distanceFromHub(restaurantLat, restaurantLng);
            item.addProperty("distance", Math.round(distance * 10.0) / 10.0);
        }
    }

    private Double parseCoordinate(String value, double minimum, double maximum) {
        if (value == null || value.isBlank()) return null;
        try {
            double parsed = Double.parseDouble(value);
            return Double.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private String getString(JsonObject json, String memberName) {
        JsonElement element = json.get(memberName);
        return element != null && !element.isJsonNull() ? element.getAsString() : "";
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private boolean matchesCategory(Menu item, String query) {
        if (!hasText(query)) {
            return false;
        }
        String normalizedQuery = normalizeCategory(query);
        String menuName = normalizeCategory(item.getMenuName());
        String description = normalizeCategory(item.getDescription());
        String restaurantCuisine = item.getRestaurant() != null
            ? normalizeCategory(item.getRestaurant().getCusineType())
            : "";

        if (containsCategory(menuName, normalizedQuery)
                || containsCategory(description, normalizedQuery)
                || containsCategory(restaurantCuisine, normalizedQuery)) {
            return true;
        }

        String singularQuery = singularize(normalizedQuery);
        return !singularQuery.equals(normalizedQuery)
            && (containsCategory(menuName, singularQuery)
                || containsCategory(description, singularQuery)
                || containsCategory(restaurantCuisine, singularQuery));
    }

    private boolean containsCategory(String target, String query) {
        return hasText(target) && hasText(query) && (
            target.contains(query) || FuzzySearch.containsFuzzy(target, query)
        );
    }

    private String normalizeCategory(String value) {
        if (value == null) {
            return "";
        }
        return value.toLowerCase()
            .replace('&', ' ')
            .replaceAll("[^\\p{L}\\p{N}\\s]", " ")
            .replaceAll("\\s+", " ")
            .trim();
    }

    private String singularize(String value) {
        if (value == null || value.length() <= 3 || !value.endsWith("s")) {
            return value == null ? "" : value;
        }
        if (value.endsWith("ies") && value.length() > 4) {
            return value.substring(0, value.length() - 3) + "y";
        }
        if ((value.endsWith("ches") || value.endsWith("shes") || value.endsWith("xes") || value.endsWith("zes"))
                && value.length() > 4) {
            return value.substring(0, value.length() - 2);
        }
        if (value.endsWith("ses") && value.length() > 4) {
            return value.substring(0, value.length() - 2);
        }
        if (value.endsWith("ss")) {
            return value;
        }
        return value.substring(0, value.length() - 1);
    }
}
