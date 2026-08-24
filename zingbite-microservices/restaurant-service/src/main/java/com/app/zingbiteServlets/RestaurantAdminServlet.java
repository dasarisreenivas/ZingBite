package com.app.zingbiteServlets;

import java.io.IOException;
import java.io.BufferedReader;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.app.zingbitedao.MenuDAO;
import com.app.zingbitedaoimpl.MenuDAOImplementation;
import com.app.zingbitedaoimpl.RestaurantDAOImplementation;
import com.app.zingbitedaoimpl.OrdersDAOImplementation;
import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.RestaurantRequest;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.OrderHistory;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.ComboMapping;
import com.app.zingbitemodels.StockRequest;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.SanitizationUtils;
import com.app.zingbiteutils.AuthorizationUtils;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

@WebServlet("/api/restaurant-admin")
public class RestaurantAdminServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;
    private static final Logger LOGGER = LoggerFactory.getLogger(RestaurantAdminServlet.class);
    private static final Gson gson = new Gson();

    private static final Set<String> VALID_CATEGORIES = Set.of(
        "Biryani", "Burger", "Pizza", "Chinese", "Indian", "Deserts",
        "Healthy", "Pasta", "Sandwhich", "Sushi", "Breakfast", "Mexican", "Thai"
    );

    private static String getCategoryDefaultImage(String category) {
        if (category == null) return "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=2080&auto=format&fit=crop";
        return switch (category.toLowerCase(Locale.ROOT)) {
            case "biryani" -> "images/biryani1.jpg";
            case "burger" -> "images/burger1.jpg";
            case "pizza" -> "images/pizza1.jpg";
            case "chinese" -> "images/friedrice.jpg";
            case "indian" -> "images/curry1.jpg";
            case "deserts", "dessert", "desserts" -> "images/gulab.jpg";
            case "healthy" -> "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?q=80&w=800&auto=format&fit=crop";
            case "pasta" -> "images/pasta.jpg";
            case "sandwhich", "sandwich" -> "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?q=80&w=800&auto=format&fit=crop";
            case "sushi" -> "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?q=80&w=800&auto=format&fit=crop";
            case "breakfast" -> "images/dosa1.jpg";
            case "mexican" -> "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?q=80&w=800&auto=format&fit=crop";
            case "thai" -> "https://images.unsplash.com/photo-1559847844-5315695dadae?q=80&w=800&auto=format&fit=crop";
            default -> "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=2080&auto=format&fit=crop";
        };
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession session = req.getSession(false);
        if (session == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }

        if (!"restaurant_admin".equals(user.getRole()) && !"customer".equals(user.getRole()) && !"super_admin".equals(user.getRole())) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden: Only restaurant admins, onboarding customers or super admins can access this resource.\"}");
            return;
        }

        try (Session hibernateSession = DBUtils.openSession()) {
            // Find restaurant managed by this admin
            String rHql = "from Restaurant where adminId = :adminId";
            Query<Restaurant> rQuery = hibernateSession.createQuery(rHql, Restaurant.class);
            rQuery.setParameter("adminId", user.getUserID());
            Restaurant restaurant = rQuery.uniqueResult();

            if (restaurant == null) {
                // If they managing no active restaurant, check if they have a pending onboarding request
                String reqHql = "from RestaurantRequest where adminId = :adminId order by id desc";
                Query<RestaurantRequest> reqQuery = hibernateSession.createQuery(reqHql, RestaurantRequest.class);
                reqQuery.setParameter("adminId", user.getUserID());
                List<RestaurantRequest> reqList = reqQuery.list();
                
                JsonObject responseJson = new JsonObject();
                if (!reqList.isEmpty()) {
                    responseJson.add("request", gson.toJsonTree(reqList.get(0)));
                } else {
                    responseJson.add("request", null);
                }
                resp.getWriter().write(responseJson.toString());
                return;
            }

            // Fetch menu
            String mHql = "from Menu where restaurant.restaurantId = :restaurantId";
            Query<Menu> mQuery = hibernateSession.createQuery(mHql, Menu.class);
            mQuery.setParameter("restaurantId", restaurant.getRestaurantId());
            List<Menu> menuList = mQuery.list();

            // Fetch orders
            String oHql = "select distinct o from Orders o left join fetch o.restaurantId "
                    + "where o.restaurantId.restaurantId = :restaurantId "
                    + "and o.orderStatus != :pendingStatus order by o.orderId desc";
            Query<Orders> oQuery = hibernateSession.createQuery(oHql, Orders.class);
            oQuery.setParameter("restaurantId", restaurant.getRestaurantId());
            oQuery.setParameter("pendingStatus", OrderStatus.PENDING_PAYMENT);
            List<Orders> ordersList = oQuery.list();

            Set<Integer> userIds = new HashSet<>();
            for (Orders order : ordersList) {
                userIds.add(order.getUserId());
                if (order.getRiderId() != null) {
                    userIds.add(order.getRiderId());
                }
            }
            Map<Integer, User> usersById = new HashMap<>();
            if (!userIds.isEmpty()) {
                List<User> users = hibernateSession.createQuery("from User where userID in :userIds", User.class)
                    .setParameter("userIds", userIds)
                    .list();
                for (User row : users) {
                    usersById.put(row.getUserID(), row);
                }
            }
            
            JsonArray matchingOrders = new JsonArray();
            for (Orders o : ordersList) {
                matchingOrders.add(toOrderJson(o, usersById));
            }

            JsonObject analyticsJson = new JsonObject();
            try {
                int restaurantId = restaurant.getRestaurantId();

                // 1. Total Revenue query
                String revHql = "select coalesce(sum(o.totalAmount), 0.0) from Orders o " +
                                 "where o.restaurantId.restaurantId = :restaurantId " +
                                 "  and o.orderStatus = com.app.zingbitemodels.OrderStatus.DELIVERED";
                Double totalRevenueVal = hibernateSession.createQuery(revHql, Double.class)
                    .setParameter("restaurantId", restaurantId)
                    .uniqueResult();
                double totalRevenue = totalRevenueVal != null ? totalRevenueVal : 0.0;

                // 2. Order Volume query
                String volHql = "select count(o.orderId) from Orders o " +
                                 "where o.restaurantId.restaurantId = :restaurantId " +
                                 "  and o.orderStatus != com.app.zingbitemodels.OrderStatus.PENDING_PAYMENT";
                Long orderVolumeVal = hibernateSession.createQuery(volHql, Long.class)
                    .setParameter("restaurantId", restaurantId)
                    .uniqueResult();
                long orderVolume = orderVolumeVal != null ? orderVolumeVal : 0L;

                // 3. Bestselling items query
                String bestHql = "select m.menuName, sum(oi.quantity), sum(oi.subTotal) " +
                                 "from OrderItem oi, Orders o, Menu m " +
                                 "where oi.orderId = o.orderId " +
                                 "  and oi.menuId = m.menuId " +
                                 "  and o.restaurantId.restaurantId = :restaurantId " +
                                 "  and o.orderStatus = com.app.zingbitemodels.OrderStatus.DELIVERED " +
                                 "group by m.menuName " +
                                 "order by sum(oi.quantity) desc";
                List<Object[]> bestsellingList = hibernateSession.createQuery(bestHql, Object[].class)
                    .setParameter("restaurantId", restaurantId)
                    .setMaxResults(5)
                    .list();
                    
                JsonArray bestArray = new JsonArray();
                for (Object[] row : bestsellingList) {
                    JsonObject item = new JsonObject();
                    item.addProperty("name", (String) row[0]);
                    item.addProperty("quantity", ((Number) row[1]).intValue());
                    item.addProperty("revenue", ((Number) row[2]).doubleValue());
                    bestArray.add(item);
                }

                // 4. Daily Sales query
                String dailyHql = "select o.orderTime, sum(o.totalAmount) " +
                                  "from Orders o " +
                                  "where o.restaurantId.restaurantId = :restaurantId " +
                                  "  and o.orderStatus = com.app.zingbitemodels.OrderStatus.DELIVERED " +
                                  "group by o.orderTime " +
                                  "order by min(o.statusUpdatedAt) asc";
                List<Object[]> dailyList = hibernateSession.createQuery(dailyHql, Object[].class)
                    .setParameter("restaurantId", restaurantId)
                    .setMaxResults(7)
                    .list();

                JsonArray dailyArray = new JsonArray();
                for (Object[] row : dailyList) {
                    JsonObject day = new JsonObject();
                    day.addProperty("date", (String) row[0]);
                    day.addProperty("revenue", ((Number) row[1]).doubleValue());
                    dailyArray.add(day);
                }

                analyticsJson.addProperty("totalRevenue", totalRevenue);
                analyticsJson.addProperty("orderVolume", orderVolume);
                analyticsJson.add("bestsellingItems", bestArray);
                analyticsJson.add("dailySales", dailyArray);
            } catch (Exception ex) {
                LOGGER.warn("Failed to fetch restaurant analytics", ex);
            }

            // Fetch stock requests
            JsonArray stockRequestsArray = new JsonArray();
            try {
                String sqHql = "from StockRequest where restaurantId = :restaurantId order by id desc";
                List<StockRequest> stockRequests = hibernateSession.createQuery(sqHql, StockRequest.class)
                        .setParameter("restaurantId", restaurant.getRestaurantId())
                        .list();
                stockRequestsArray = gson.toJsonTree(stockRequests).getAsJsonArray();
            } catch (Exception sqEx) {
                LOGGER.warn("Failed to fetch stock requests", sqEx);
            }

            JsonObject responseJson = new JsonObject();
            responseJson.add("restaurant", gson.toJsonTree(restaurant));
            responseJson.add("menu", gson.toJsonTree(menuList));
            responseJson.add("orders", matchingOrders);
            responseJson.add("stockRequests", stockRequestsArray);
            responseJson.add("analytics", analyticsJson);

            resp.getWriter().write(responseJson.toString());

        } catch (Exception e) {
            LOGGER.error("Failed to load restaurant data", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to load restaurant data\"}");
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
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }

        try {
            BufferedReader reader = req.getReader();
            JsonObject requestBody = JsonParser.parseReader(reader).getAsJsonObject();
            String action = requestBody.has("action") ? requestBody.get("action").getAsString() : "";

            // If action is NOT submitRestaurantRequest, restrict to restaurant_admin or super_admin role
            if (!"submitRestaurantRequest".equals(action)) {
                if (!"restaurant_admin".equals(user.getRole()) && !"super_admin".equals(user.getRole())) {
                    resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    resp.getWriter().write("{\"error\":\"Forbidden: Only restaurant admins or super admins can access this resource. Your current role is: " + user.getRole() + "\"}");
                    return;
                }
            }

            Transaction tx = null;

            if ("submitRestaurantRequest".equals(action)) {
                String name = requestBody.has("name") ? SanitizationUtils.escapeHtml(requestBody.get("name").getAsString()) : "";
                String ownerName = requestBody.has("owner") ? SanitizationUtils.escapeHtml(requestBody.get("owner").getAsString().trim()) : SanitizationUtils.escapeHtml(user.getUserName());
                String contactEmail = requestBody.has("email") ? requestBody.get("email").getAsString().trim().toLowerCase(Locale.ROOT) : user.getEmail();
                String cuisine = requestBody.has("cuisine") ? SanitizationUtils.escapeHtml(requestBody.get("cuisine").getAsString()) : "Multi-Cuisine";
                String city = requestBody.has("city") ? SanitizationUtils.escapeHtml(requestBody.get("city").getAsString().trim()) : (user.getCity() != null ? SanitizationUtils.escapeHtml(user.getCity()) : "Bengaluru");
                String address = requestBody.has("address") ? SanitizationUtils.escapeHtml(requestBody.get("address").getAsString()) : "";
                String deliveryTime = requestBody.has("deliveryTime") ? SanitizationUtils.escapeHtml(requestBody.get("deliveryTime").getAsString()) : "30 mins";
                String imagePath = requestBody.has("imagePath") ? requestBody.get("imagePath").getAsString() : "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop";
                String phone = requestBody.has("phone") ? requestBody.get("phone").getAsString().trim() : String.valueOf(user.getPhoneNumber());
                String licenseNo = requestBody.has("licenseNo") ? requestBody.get("licenseNo").getAsString().trim() : "";
                String aadhaarNo = requestBody.has("aadhaarNo") ? requestBody.get("aadhaarNo").getAsString().trim() : "";
                String gstNo = requestBody.has("gstNo") ? requestBody.get("gstNo").getAsString().trim().toUpperCase(Locale.ROOT) : "";
                if (ownerName == null || ownerName.isBlank()
                        || !SanitizationUtils.isEmail(contactEmail)
                        || city == null || city.isBlank()
                        || !SanitizationUtils.isTenDigitMobile(phone)
                        || !SanitizationUtils.isFssaiLicenseNumber(licenseNo)
                        || !SanitizationUtils.isTwelveDigitAadhaar(aadhaarNo)
                        || !SanitizationUtils.isGstin(gstNo)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid onboarding identifiers\"}");
                    return;
                }
                licenseNo = SanitizationUtils.escapeHtml(licenseNo);
                aadhaarNo = SanitizationUtils.escapeHtml(aadhaarNo);
                gstNo = SanitizationUtils.escapeHtml(gstNo);

                // Rate limit: check for existing PENDING request
                try (Session checkSession = DBUtils.openSession()) {
                    String countHql = "select count(r) from RestaurantRequest r where r.adminId = :adminId and r.status = :status";
                    Query<Long> countQuery = checkSession.createQuery(countHql, Long.class);
                    countQuery.setParameter("adminId", user.getUserID());
                    countQuery.setParameter("status", "Pending");
                    Long pendingCount = countQuery.uniqueResult();
                    if (pendingCount != null && pendingCount > 0) {
                        resp.setStatus(HttpServletResponse.SC_CONFLICT);
                        resp.getWriter().write("{\"error\":\"You already have a pending restaurant request. Please wait for it to be reviewed.\"}");
                        return;
                    }
                } catch (Exception rateEx) {
                    LOGGER.warn("Failed to check pending restaurant request rate limit", rateEx);
                }

                RestaurantRequest request = new RestaurantRequest(
                    name, ownerName, contactEmail, phone, city, cuisine, address, deliveryTime, imagePath,
                    licenseNo, aadhaarNo, gstNo, user.getUserID(),
                    new SimpleDateFormat("MMMM dd, yyyy").format(new Date())
                );

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    hibernateSession.persist(request);
                    tx.commit();
                    resp.getWriter().write("{\"success\":true}");
                    // Broadcast new onboarding request to admin
                    try {
                        JsonObject sseMsg = new JsonObject();
                        sseMsg.addProperty("event", "new_request");
                        com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:admin_requests", sseMsg.toString());
                    } catch (Exception ex) {
                        LOGGER.warn("Failed to broadcast new restaurant request event", ex);
                    }
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }

            } else if ("toggleRestaurantStatus".equals(action)) {
                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    String rHql = "from Restaurant where adminId = :adminId";
                    Query<Restaurant> rQuery = hibernateSession.createQuery(rHql, Restaurant.class);
                    rQuery.setParameter("adminId", user.getUserID());
                    Restaurant restaurant = rQuery.uniqueResult();
                    if (restaurant != null) {
                        boolean currentStatus = restaurant.isOpen();
                        boolean newStatus = !currentStatus;
                        restaurant.setOpen(newStatus);
                        hibernateSession.merge(restaurant);
                        tx.commit();
                        
                        int restaurantId = restaurant.getRestaurantId();
                        MenuServlet.menuCache.remove(restaurantId);
                        HomeServlet.restaurantCache.remove("all");
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        try {
                            JsonObject sseMsg = new JsonObject();
                            sseMsg.addProperty("event", "restaurant_status_update");
                            sseMsg.addProperty("restaurantId", restaurantId);
                            sseMsg.addProperty("isOpen", newStatus);
                            com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:menu:" + restaurantId, sseMsg.toString());
                        } catch (Exception sseEx) {
                            LOGGER.warn("Failed to broadcast restaurant status update", sseEx);
                        }
                        
                        JsonObject jsonResponse = new JsonObject();
                        jsonResponse.addProperty("success", true);
                        jsonResponse.addProperty("isOpen", newStatus);
                        resp.getWriter().write(jsonResponse.toString());
                        return;
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Restaurant not found for this admin\"}");
                        return;
                    }
                } catch (Exception ex) {
                    if (tx != null) tx.rollback();
                    LOGGER.error("Failed to toggle restaurant status", ex);
                    resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                    resp.getWriter().write("{\"error\":\"Failed to toggle restaurant status\"}");
                    return;
                }

            } else if ("toggleAvailability".equals(action)) {
                int menuId = requestBody.get("menuId").getAsInt();
                boolean isAvailable = requestBody.get("isAvailable").getAsBoolean();

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Menu menu = hibernateSession.get(Menu.class, menuId);
                    if (menu != null) {
                        // IDOR check: Verify ownership
                        Restaurant restaurant = menu.getRestaurant();
                        if (restaurant == null || (!"super_admin".equals(user.getRole()) && (restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()))) {
                            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant item.\"}");
                            return;
                        }

                        menu.setAvailable(isAvailable);
                        hibernateSession.merge(menu);
                        tx.commit();

                        // Invalidate LRU Cache
                        MenuServlet.menuCache.remove(restaurant.getRestaurantId());
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        resp.getWriter().write("{\"success\":true}");
                        // Broadcast menu update
                        try {
                            JsonObject sseMsg = new JsonObject();
                            sseMsg.addProperty("event", "menu_update");
                            sseMsg.addProperty("menuId", menuId);
                            sseMsg.addProperty("isAvailable", isAvailable);
                            com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:menu:" + restaurant.getRestaurantId(), sseMsg.toString());
                        } catch (Exception ex) {
                            LOGGER.warn("Failed to broadcast menu availability update", ex);
                        }
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Menu item not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }

            } else if ("addMenuItem".equals(action)) {
                String nameParam = requestBody.has("name") ? requestBody.get("name").getAsString()
                        : requestBody.has("itemName") ? requestBody.get("itemName").getAsString() : "";
                String name = SanitizationUtils.escapeHtml(nameParam.trim());
                if (name.isEmpty()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Item name is required.\"}");
                    return;
                }

                if (!requestBody.has("price") || requestBody.get("price").isJsonNull()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Price is required.\"}");
                    return;
                }
                double price = requestBody.get("price").getAsDouble();
                if (price <= 0 || Double.isNaN(price) || Double.isInfinite(price)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Price must be greater than zero.\"}");
                    return;
                }

                String category = requestBody.has("category") && !requestBody.get("category").isJsonNull()
                        ? requestBody.get("category").getAsString().trim() : "";
                if (!VALID_CATEGORIES.contains(category)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid category. Must be one of the permitted categories.\"}");
                    return;
                }

                int quantity = requestBody.has("quantity") && !requestBody.get("quantity").isJsonNull()
                        ? requestBody.get("quantity").getAsInt() : 50;
                if (quantity < 1) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Quantity must be an integer of at least 1.\"}");
                    return;
                }

                int serves = requestBody.has("serves") && !requestBody.get("serves").isJsonNull()
                        ? requestBody.get("serves").getAsInt() : 1;
                if (serves < 1) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Serves must be at least 1 person.\"}");
                    return;
                }

                int preparationTime = readPreparationTime(requestBody);
                if (preparationTime < 1) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Preparation time must be a positive duration in minutes.\"}");
                    return;
                }

                String rawDescription = requestBody.has("description") && !requestBody.get("description").isJsonNull()
                        ? requestBody.get("description").getAsString().trim() : "";
                String description = SanitizationUtils.escapeHtml(rawDescription);
                if (description.isEmpty()) {
                    description = category;
                }

                String imagePath = requestBody.has("imagePath") && !requestBody.get("imagePath").isJsonNull() && !requestBody.get("imagePath").getAsString().trim().isEmpty()
                        ? requestBody.get("imagePath").getAsString()
                        : getCategoryDefaultImage(category);

                int restaurantId = requestBody.has("restaurantId") ? requestBody.get("restaurantId").getAsInt() : 0;

                Restaurant restaurant = new RestaurantDAOImplementation().getRestaurantById(restaurantId);
                if (restaurant != null) {
                    // IDOR check: Verify ownership
                    if (restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()) {
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant.\"}");
                        return;
                    }

                    Menu menu = new Menu(restaurant, name, price, description, true, imagePath, Math.max(1, quantity), Math.max(1, serves));
                    menu.setPreparationTime(preparationTime);
                    if (requestBody.has("foodType") && !requestBody.get("foodType").isJsonNull()) {
                        String ft = requestBody.get("foodType").getAsString().trim().toLowerCase();
                        if ("veg".equals(ft) || "non-veg".equals(ft) || "beverage".equals(ft)) {
                            menu.setFoodType(ft);
                        }
                    }
                    
                    try (Session hibernateSession = DBUtils.openSession()) {
                        tx = hibernateSession.beginTransaction();
                        hibernateSession.persist(menu);
                        tx.commit();

                        // Invalidate LRU Cache
                        MenuServlet.menuCache.remove(restaurantId);
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        resp.getWriter().write("{\"success\":true}");
                    } catch (Exception e) {
                        if (tx != null) tx.rollback();
                        throw e;
                    }
                } else {
                    resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    resp.getWriter().write("{\"error\":\"Restaurant not found\"}");
                }

            } else if ("editMenuItem".equals(action)) {
                int menuId = requestBody.get("menuId").getAsInt();
                String name = SanitizationUtils.escapeHtml(requestBody.get("name").getAsString());
                double price = requestBody.get("price").getAsDouble();
                String description = SanitizationUtils.escapeHtml(requestBody.get("description").getAsString());
                String imagePath = requestBody.has("imagePath") && !requestBody.get("imagePath").isJsonNull() ? requestBody.get("imagePath").getAsString() : null;
                int preparationTime = readPreparationTime(requestBody);

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Menu menu = hibernateSession.get(Menu.class, menuId);
                    if (menu != null) {
                        Restaurant restaurant = menu.getRestaurant();
                        if (restaurant == null || (!"super_admin".equals(user.getRole()) && (restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()))) {
                            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant item.\"}");
                            return;
                        }

                        menu.setMenuName(name);
                        menu.setPrice(price);
                        menu.setDescription(description);
                        menu.setPreparationTime(preparationTime);
                        if (imagePath != null && !imagePath.trim().isEmpty()) {
                            menu.setImagePath(imagePath);
                        }
                        if (requestBody.has("foodType") && !requestBody.get("foodType").isJsonNull()) {
                            String ft = requestBody.get("foodType").getAsString().trim().toLowerCase();
                            if ("veg".equals(ft) || "non-veg".equals(ft) || "beverage".equals(ft)) {
                                menu.setFoodType(ft);
                            }
                        }
                        if (requestBody.has("quantity") && !requestBody.get("quantity").isJsonNull()) {
                            int qty = requestBody.get("quantity").getAsInt();
                            menu.setQuantity(Math.max(0, qty));
                            if (qty <= 0) {
                                menu.setAvailable(false);
                            }
                        }
                        if (requestBody.has("serves") && !requestBody.get("serves").isJsonNull()) {
                            int serves = requestBody.get("serves").getAsInt();
                            menu.setServes(Math.max(1, serves));
                        }
                        if (requestBody.has("isAvailable") && !requestBody.get("isAvailable").isJsonNull()) {
                            menu.setAvailable(requestBody.get("isAvailable").getAsBoolean());
                        }
                        
                        hibernateSession.merge(menu);
                        tx.commit();

                        // Invalidate LRU Cache
                        MenuServlet.menuCache.remove(restaurant.getRestaurantId());
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        resp.getWriter().write("{\"success\":true}");
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Menu item not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }

            } else if ("updateFoodType".equals(action)) {
                int menuId = requestBody.get("menuId").getAsInt();
                String foodType = requestBody.has("foodType") && !requestBody.get("foodType").isJsonNull()
                        ? requestBody.get("foodType").getAsString().trim().toLowerCase() : "veg";
                if (!"veg".equals(foodType) && !"non-veg".equals(foodType) && !"beverage".equals(foodType)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Food type must be veg, non-veg, or beverage\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Menu menu = hibernateSession.get(Menu.class, menuId);
                    if (menu != null) {
                        Restaurant restaurant = menu.getRestaurant();
                        if (restaurant == null || (!"super_admin".equals(user.getRole()) && (restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()))) {
                            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant item.\"}");
                            return;
                        }

                        menu.setFoodType(foodType);
                        hibernateSession.merge(menu);
                        tx.commit();

                        MenuServlet.menuCache.remove(restaurant.getRestaurantId());
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        JsonObject respJson = new JsonObject();
                        respJson.addProperty("success", true);
                        respJson.addProperty("foodType", menu.getFoodType());
                        resp.getWriter().write(respJson.toString());
                        return;
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Menu item not found\"}");
                        return;
                    }
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }

            } else if ("updateQuantity".equals(action)) {
                int menuId = requestBody.get("menuId").getAsInt();
                int quantity = requestBody.get("quantity").getAsInt();

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Menu menu = hibernateSession.get(Menu.class, menuId);
                    if (menu != null) {
                        Restaurant restaurant = menu.getRestaurant();
                        if (restaurant == null || restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()) {
                            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant item.\"}");
                            return;
                        }

                        menu.setQuantity(Math.max(0, quantity));
                        if (quantity <= 0) {
                            menu.setAvailable(false);
                        }
                        hibernateSession.merge(menu);
                        tx.commit();

                        MenuServlet.menuCache.remove(restaurant.getRestaurantId());
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        JsonObject respJson = new JsonObject();
                        respJson.addProperty("success", true);
                        respJson.addProperty("quantity", menu.getQuantity());
                        respJson.addProperty("isAvailable", menu.isAvailable());
                        resp.getWriter().write(respJson.toString());
                        return;
                    } else {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Menu item not found\"}");
                        return;
                    }
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }

            } else if ("createCombo".equals(action)) {
                String name = requestBody.has("name") && !requestBody.get("name").isJsonNull() ? SanitizationUtils.escapeHtml(requestBody.get("name").getAsString()) : "Combo";
                double price = requestBody.has("price") && !requestBody.get("price").isJsonNull() ? requestBody.get("price").getAsDouble() : 0.0;
                String description = requestBody.has("description") && !requestBody.get("description").isJsonNull() ? SanitizationUtils.escapeHtml(requestBody.get("description").getAsString()) : "Special combo pack";
                String imagePath = requestBody.has("imagePath") && !requestBody.get("imagePath").isJsonNull() ? requestBody.get("imagePath").getAsString() : "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=2080&auto=format&fit=crop";
                int restaurantId = requestBody.has("restaurantId") && !requestBody.get("restaurantId").isJsonNull() ? requestBody.get("restaurantId").getAsInt() : 0;
                int preparationTime = readPreparationTime(requestBody);
                int serves = requestBody.has("serves") && !requestBody.get("serves").isJsonNull() ? requestBody.get("serves").getAsInt() : 2;
                
                JsonArray menuIdsArray = null;
                if (requestBody.has("menuIds")) {
                    menuIdsArray = requestBody.getAsJsonArray("menuIds");
                } else if (requestBody.has("constituentItems")) {
                    menuIdsArray = requestBody.getAsJsonArray("constituentItems");
                } else {
                    menuIdsArray = new JsonArray();
                }

                if (name == null || name.trim().isEmpty()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Combo name is required\"}");
                    return;
                }
                if (!Double.isFinite(price) || price <= 0) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Combo price must be greater than zero\"}");
                    return;
                }
                if (restaurantId <= 0) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Restaurant ID is required\"}");
                    return;
                }
                if (menuIdsArray == null || menuIdsArray.size() == 0) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"At least one combo item is required\"}");
                    return;
                }

                Restaurant restaurant = new RestaurantDAOImplementation().getRestaurantById(restaurantId);
                if (restaurant != null) {
                    if (!"super_admin".equals(user.getRole()) && (restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID())) {
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Forbidden: You do not own this restaurant.\"}");
                        return;
                    }

                    Menu menu = new Menu(restaurant, name, price, description, true, imagePath);
                    menu.setType("COMBO");
                    menu.setPreparationTime(preparationTime);
                    menu.setServes(Math.max(1, serves));
                    if (requestBody.has("foodType") && !requestBody.get("foodType").isJsonNull()) {
                        String ft = requestBody.get("foodType").getAsString().trim().toLowerCase();
                        if ("veg".equals(ft) || "non-veg".equals(ft) || "beverage".equals(ft)) {
                            menu.setFoodType(ft);
                        }
                    } else {
                        menu.setFoodType("non-veg");
                    }
                    
                    try (Session hibernateSession = DBUtils.openSession()) {
                        tx = hibernateSession.beginTransaction();
                        hibernateSession.persist(menu);
                        
                        for (int i = 0; i < menuIdsArray.size(); i++) {
                            int mappedMenuId = menuIdsArray.get(i).getAsInt();
                            Menu constituent = hibernateSession.get(Menu.class, mappedMenuId);
                            if (constituent == null
                                    || constituent.getRestaurant() == null
                                    || constituent.getRestaurant().getRestaurantId() != restaurantId) {
                                throw new IllegalArgumentException("Combo item does not belong to this restaurant");
                            }
                            ComboMapping mapping = new ComboMapping(menu.getMenuId(), mappedMenuId);
                            hibernateSession.persist(mapping);
                        }
                        tx.commit();

                        MenuServlet.menuCache.remove(restaurantId);
                        HomeServlet.menuSearchCache.clear();
                        MenuServlet.categoryMenuCache.clear();

                        JsonObject responseJson = new JsonObject();
                        responseJson.addProperty("success", true);
                        responseJson.addProperty("menuId", menu.getMenuId());
                        responseJson.addProperty("comboId", menu.getMenuId());
                        resp.getWriter().write(responseJson.toString());
                    } catch (Exception e) {
                        if (tx != null) tx.rollback();
                        LOGGER.warn("Failed to create combo", e);
                        resp.setStatus(e instanceof IllegalArgumentException
                                ? HttpServletResponse.SC_BAD_REQUEST
                                : HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                        resp.getWriter().write("{\"error\":\"Failed to create combo\"}");
                        return;
                    }
                } else {
                    resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    resp.getWriter().write("{\"error\":\"Restaurant not found\"}");
                }

            } else if ("updateOrderStatus".equals(action)) {
                int orderId = requestBody.get("orderId").getAsInt();
                String status = requestBody.get("status").getAsString();

                OrdersDAOImplementation ordersDAO = new OrdersDAOImplementation();
                Orders order = ordersDAO.getOrdersById(orderId);

                if (order != null) {
                    // IDOR check: Verify restaurant admin ownership
                    Restaurant restaurant = order.getRestaurantId();
                    if (restaurant == null || restaurant.getAdminId() == null || restaurant.getAdminId() != user.getUserID()) {
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Forbidden: This order does not belong to your restaurant.\"}");
                        return;
                    }

                    OrderStatus targetStatus = OrderStatus.parse(status);
                    OrderStatus currentStatus = order.getOrderStatus() != null ? order.getOrderStatus() : OrderStatus.PLACED;
                    if (!currentStatus.canTransitionTo(targetStatus)) {
                        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                        resp.getWriter().write("{\"error\":\"Invalid status transition from " + currentStatus + " to " + targetStatus + "\"}");
                        return;
                    }
                    order.setOrderStatus(targetStatus);
                    ordersDAO.updateOrders(order);

                    // Send stage status update email to the customer
                    try (Session hibernateSession = DBUtils.openSession()) {
                        User customer = hibernateSession.get(User.class, order.getUserId());
                        if (customer != null) {
                            com.app.zingbiteutils.EmailService.sendEmailAsync(
                                customer.getUserID(),
                                customer.getEmail(),
                                "Order status update: ZB-" + orderId,
                                com.app.zingbiteutils.EmailTemplates.orderStatusUpdate(customer.getUserName(), orderId, status)
                            );
                        }
                    } catch (Exception ex) {
                        LOGGER.warn("Failed to send order status update email", ex);
                    }

                    try (Session hibernateSession = DBUtils.openSession()) {
                        tx = hibernateSession.beginTransaction();
                        String hql = "from OrderHistory where orderId = :orderId";
                        Query<OrderHistory> query = hibernateSession.createQuery(hql, OrderHistory.class);
                        query.setParameter("orderId", orderId);
                        OrderHistory oh = query.uniqueResult();
                        if (oh != null) {
                            oh.setOrderStatus(status);
                            hibernateSession.merge(oh);
                        }
                        tx.commit();
                    } catch (Exception ex) {
                        if (tx != null) tx.rollback();
                        LOGGER.warn("Failed to update order history status", ex);
                    }

                    // Broadcast SSE & Log Status
                    com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastOrderUpdate(
                        order,
                        "status_update",
                        currentStatus.name(),
                        user.getUserID(),
                        "restaurant_admin",
                        "Status updated by restaurant admin: " + user.getUserName()
                    );

                    resp.getWriter().write("{\"success\":true}");
                } else {
                    resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    resp.getWriter().write("{\"error\":\"Order not found\"}");
                }
            } else if ("handleStockRequest".equals(action)) {
                int requestId = requestBody.has("requestId") ? requestBody.get("requestId").getAsInt() : 0;
                String decision = requestBody.has("decision") ? requestBody.get("decision").getAsString() : "";
                if (requestId <= 0 || (!"APPROVE".equalsIgnoreCase(decision) && !"REJECT".equalsIgnoreCase(decision))) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid requestId or decision.\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    StockRequest stockReq = hibernateSession.get(StockRequest.class, requestId);
                    if (stockReq == null) {
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Quantity request not found.\"}");
                        return;
                    }

                    String rHql = "from Restaurant where adminId = :adminId";
                    Restaurant restaurant = hibernateSession.createQuery(rHql, Restaurant.class)
                            .setParameter("adminId", user.getUserID())
                            .uniqueResult();
                    if (restaurant == null || restaurant.getRestaurantId() != stockReq.getRestaurantId()) {
                        resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        resp.getWriter().write("{\"error\":\"Unauthorized to update request for this restaurant.\"}");
                        return;
                    }

                    tx = hibernateSession.beginTransaction();
                    boolean isApproved = "APPROVE".equalsIgnoreCase(decision);
                    stockReq.setStatus(isApproved ? "APPROVED" : "REJECTED");
                    stockReq.setUpdatedAt(new Date());
                    hibernateSession.merge(stockReq);
                    tx.commit();

                    try {
                        JsonObject sseMsg = new JsonObject();
                        sseMsg.addProperty("event", "stock_request_updated");
                        sseMsg.addProperty("requestId", stockReq.getId());
                        sseMsg.addProperty("customerId", stockReq.getCustomerId());
                        sseMsg.addProperty("restaurantId", stockReq.getRestaurantId());
                        sseMsg.addProperty("menuItemId", stockReq.getMenuItemId());
                        sseMsg.addProperty("menuItemName", stockReq.getMenuItemName());
                        sseMsg.addProperty("requestedQuantity", stockReq.getRequestedQuantity());
                        sseMsg.addProperty("status", stockReq.getStatus());

                        com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:user_orders:" + stockReq.getCustomerId(), sseMsg.toString());
                        com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:restaurant_orders:" + stockReq.getRestaurantId(), sseMsg.toString());
                    } catch (Exception sseEx) {
                        LOGGER.warn("Failed to broadcast stock request update SSE", sseEx);
                    }

                    JsonObject responseJson = new JsonObject();
                    responseJson.addProperty("success", true);
                    responseJson.addProperty("status", stockReq.getStatus());
                    responseJson.add("stockRequest", gson.toJsonTree(stockReq));
                    resp.getWriter().write(responseJson.toString());
                    return;
                } catch (Exception e) {
                    if (tx != null) tx.rollback();
                    throw e;
                }
            } else {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid action\"}");
            }

        } catch (com.google.gson.JsonParseException | IllegalStateException | IllegalArgumentException e) {
            LOGGER.warn("Invalid restaurant admin JSON request body", e);
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            String message = e.getMessage();
            if (message == null || message.trim().isEmpty()) {
                message = "Invalid JSON request body";
            }
            resp.getWriter().write("{\"error\":\"" + SanitizationUtils.escapeHtml(message) + "\"}");
        } catch (Exception e) {
            LOGGER.error("Restaurant admin operation failed", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Operation failed\"}");
        }
    }

    static int readPreparationTime(JsonObject requestBody) {
        int preparationTime = requestBody.has("preparationTime") && !requestBody.get("preparationTime").isJsonNull()
                ? requestBody.get("preparationTime").getAsInt()
                : 30;
        if (preparationTime < 5 || preparationTime > 180) {
            throw new IllegalArgumentException("Preparation time must be between 5 and 180 minutes");
        }
        return preparationTime;
    }

    static JsonObject toOrderJson(Orders order, Map<Integer, User> usersById) {
        JsonObject oJson = new JsonObject();
        oJson.addProperty("orderId", order.getOrderId());
        oJson.addProperty("formattedId", "ZB-" + order.getOrderId());
        oJson.addProperty("status", order.getOrderStatus() != null ? order.getOrderStatus().name() : "PREPARING");
        oJson.addProperty("total", order.getTotalAmount());
        oJson.addProperty("time", order.getOrderTime() != null ? order.getOrderTime() : "Today");

        User orderUser = usersById.get(order.getUserId());
        oJson.addProperty("userName", orderUser != null ? orderUser.getUserName() : "Customer");
        oJson.addProperty("userPhone", orderUser != null ? String.valueOf(orderUser.getPhoneNumber()) : "");
        oJson.addProperty("userAddress", orderUser != null ? orderUser.getAddress() : "");

        if (order.getRiderId() != null) {
            User rider = usersById.get(order.getRiderId());
            oJson.addProperty("riderName", rider != null ? rider.getUserName() : "Rider");
        } else {
            oJson.addProperty("riderName", (String) null);
        }
        return oJson;
    }
}
