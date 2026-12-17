package com.app.zingbiteServlets;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.app.zingbitedao.MenuDAO;
import com.app.zingbitedao.RestaurantDAO;
import com.app.zingbitedaoimpl.MenuDAOImplementation;
import com.app.zingbitedaoimpl.RestaurantDAOImplementation;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.LRUCache;
import com.app.zingbiteutils.RestaurantRanker;
import com.app.zingbiteutils.SearchEngine;
import com.app.zingbiteutils.SearchEngine.SearchResult;
import com.google.gson.Gson;
import com.google.gson.JsonObject;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@WebServlet("/api/home")
public class HomeServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;

    public static final LRUCache<String, List<Restaurant>> restaurantCache =
            new LRUCache<>(1, 30 * 1000, 60 * 1000);
    public static final LRUCache<String, List<Menu>> menuSearchCache =
            new LRUCache<>(1, 30 * 1000, 60 * 1000);

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        RestaurantDAO restaurantDAO = new RestaurantDAOImplementation();
        List<Restaurant> restaurants = restaurantCache.get("all", key -> restaurantDAO.getAllRestaurants());

        String query = req.getParameter("q");
        boolean isSearch = query != null && !query.trim().isEmpty();
        List<Restaurant> matchingRestaurants = new ArrayList<>();
        Map<Integer, Double> searchScores = null;
        String suggestion = null;

        List<Menu> allMenuItems = menuSearchCache.get("all", key -> {
            MenuDAO menuDAO = new MenuDAOImplementation();
            return menuDAO.getAllMenu();
        });

        // Map actual lowest and highest menu item prices by restaurantId
        Map<Integer, Double> minPrices = new HashMap<>();
        Map<Integer, Double> maxPrices = new HashMap<>();
        if (allMenuItems != null) {
            for (Menu menu : allMenuItems) {
                if (menu != null && menu.getPrice() > 0 && menu.getRestaurantId() > 0) {
                    int restId = menu.getRestaurantId();
                    double price = menu.getPrice();
                    minPrices.merge(restId, price, Math::min);
                    maxPrices.merge(restId, price, Math::max);
                }
            }
        }

        if (isSearch) {
            List<SearchResult> results = SearchEngine.search(query, restaurants, allMenuItems);
            searchScores = new HashMap<>();
            for (SearchResult result : results) {
                Restaurant restaurant = result.getRestaurant();
                matchingRestaurants.add(restaurant);
                searchScores.put(restaurant.getRestaurantId(), result.getScore());
                if (result.getSuggestion() != null) {
                    suggestion = result.getSuggestion();
                }
            }
        } else {
            matchingRestaurants.addAll(restaurants);
        }

        Double latitude = parseCoordinate(req.getParameter("lat"), -90.0, 90.0);
        Double longitude = parseCoordinate(req.getParameter("lng"), -180.0, 180.0);
        String locationSource = (latitude != null && longitude != null) ? "request" : null;
        if (latitude == null || longitude == null) {
            jakarta.servlet.http.HttpSession session = req.getSession(false);
            if (session != null && session.getAttribute("loggedInUser") instanceof User user) {
                if (user.getLatitude() != null && user.getLongitude() != null
                        && Double.isFinite(user.getLatitude()) && Double.isFinite(user.getLongitude())) {
                    latitude = user.getLatitude();
                    longitude = user.getLongitude();
                    locationSource = "session";
                }
            }
        }
        if (latitude == null || longitude == null) {
            latitude = 12.9716;
            longitude = 77.5946;
            locationSource = "fallback";
        }

        // Map actual review counts and average ratings from Review table
        Map<Integer, Integer> reviewCounts = new HashMap<>();
        Map<Integer, Double> avgRatings = new HashMap<>();
        try (org.hibernate.Session dbSession = com.app.zingbiteutils.DBUtils.openSession()) {
            String hql = "SELECT r.restaurantId, count(r), avg(r.rating) FROM Review r GROUP BY r.restaurantId";
            List<Object[]> rows = dbSession.createQuery(hql, Object[].class).list();
            if (rows != null) {
                for (Object[] row : rows) {
                    if (row != null && row.length >= 3 && row[0] != null) {
                        int restId = ((Number) row[0]).intValue();
                        int count = row[1] != null ? ((Number) row[1]).intValue() : 0;
                        double avg = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
                        reviewCounts.put(restId, count);
                        avgRatings.put(restId, avg);
                    }
                }
            }
        } catch (Exception e) {
            // Fallback safely if table is empty or connection issues
        }

        List<Restaurant> rankedRestaurants =
                RestaurantRanker.rank(matchingRestaurants, latitude, longitude, searchScores);
        List<Restaurant> responseRestaurants = new ArrayList<>();
        for (Restaurant restaurant : rankedRestaurants) {
            float restaurantRating = restaurant.getRating();
            Double avgRat = avgRatings.get(restaurant.getRestaurantId());
            if (avgRat != null && avgRat > 0) {
                restaurantRating = avgRat.floatValue();
            }

            Restaurant responseRestaurant = new Restaurant(
                    restaurant.getRestaurantId(),
                    restaurant.getRestaurantName(),
                    restaurant.getDeliveryTime(),
                    restaurant.getCusineType(),
                    restaurant.getAddress(),
                    restaurantRating,
                    restaurant.isActive(),
                    restaurant.getAdminId() != null ? restaurant.getAdminId() : 0,
                    restaurant.getImagePath());
            responseRestaurant.setLatitude(restaurant.getLatitude());
            responseRestaurant.setLongitude(restaurant.getLongitude());
            responseRestaurant.setOpen(restaurant.isOpen());
            responseRestaurant.setTotalOrders(restaurant.getTotalOrders());
            responseRestaurant.setTotalImpressions(restaurant.getTotalImpressions());
            
            Double min = minPrices.get(restaurant.getRestaurantId());
            Double max = maxPrices.get(restaurant.getRestaurantId());
            if (min != null && max != null) {
                responseRestaurant.setMinPrice(min);
                responseRestaurant.setMaxPrice(max);
                responseRestaurant.setPriceRange(min.equals(max)
                        ? "₹" + Math.round(min)
                        : "₹" + Math.round(min) + " – ₹" + Math.round(max));
            }

            Integer count = reviewCounts.get(restaurant.getRestaurantId());
            int finalReviewCount = (count != null) ? count : 0;
            responseRestaurant.setReviewCount(finalReviewCount);
            responseRestaurant.setTotalRatings(finalReviewCount);

            responseRestaurants.add(responseRestaurant);
        }

        JsonObject body = new JsonObject();
        body.add("restaurants", new Gson().toJsonTree(responseRestaurants));
        body.addProperty("suggestion", suggestion);
        body.addProperty("resultCount", responseRestaurants.size());
        body.addProperty("isSearch", isSearch);
        if ("request".equals(locationSource) || "session".equals(locationSource)) {
            body.addProperty("locationSource", locationSource);
        }
        resp.getWriter().write(body.toString());
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireRole(req, "super_admin");
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden\"}");
            return;
        }

        if (!"true".equals(req.getParameter("clearCache"))) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid action\"}");
            return;
        }

        restaurantCache.clear();
        menuSearchCache.clear();
        MenuServlet.categoryMenuCache.clear();
        resp.getWriter().write("{\"success\":true,\"message\":\"Cache cleared\"}");
    }

    private static Double parseCoordinate(String value, double min, double max) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            double parsed = Double.parseDouble(value.trim());
            return Double.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    @Override
    public void destroy() {
        if (restaurantCache != null) {
            restaurantCache.shutdown();
        }
        if (menuSearchCache != null) {
            menuSearchCache.shutdown();
        }
        super.destroy();
    }
}
