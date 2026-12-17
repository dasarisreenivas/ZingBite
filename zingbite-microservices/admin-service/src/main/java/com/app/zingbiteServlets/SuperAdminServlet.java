package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;

import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.RestaurantRequest;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Job;
import com.app.zingbitemodels.Application;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.SanitizationUtils;
import com.app.zingbiteutils.UserResponseUtils;
import com.app.zingbiteutils.AuthorizationUtils;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import java.util.Set;

import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

@WebServlet("/api/super-admin")
public class SuperAdminServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(SuperAdminServlet.class);

    private static final long serialVersionUID = 1L;
    private static final Set<String> VALID_ROLES = Set.of(
            "customer", "delivery_partner", "restaurant_admin", "super_admin");
    private static final Set<String> VALID_RIDER_STATUSES = Set.of(
            "Active", "Inactive", "Suspended");

    private boolean isSuperAdmin(HttpServletRequest req) {
        return AuthorizationUtils.requireRole(req, "super_admin") != null;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        if (!isSuperAdmin(req)) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden: Only Super Admins can access this resource.\"}");
            return;
        }

        Gson gson = new Gson();

        try (Session hibernateSession = DBUtils.openSession()) {
            // Global counts
            long userCount = hibernateSession.createQuery("select count(u) from User u", Long.class).uniqueResult();
            long restaurantCount = hibernateSession.createQuery("select count(r) from Restaurant r", Long.class).uniqueResult();
            long orderCount = hibernateSession.createQuery("select count(o) from Orders o where o.orderStatus != :pendingStatus", Long.class)
                    .setParameter("pendingStatus", OrderStatus.PENDING_PAYMENT)
                    .uniqueResult();
            Double totalRevenue = hibernateSession.createQuery("select sum(o.totalAmount) from Orders o where o.orderStatus != :pendingStatus", Double.class)
                    .setParameter("pendingStatus", OrderStatus.PENDING_PAYMENT)
                    .uniqueResult();
            if (totalRevenue == null) totalRevenue = 0.0;

            // Fetch users
            List<User> usersList = hibernateSession.createQuery("from User order by userID asc", User.class).list();

            // Fetch applications
            List<Application> appList = hibernateSession.createQuery("from Application order by id desc", Application.class).list();
            JsonArray applicationsJson = new JsonArray();

            for (Application app : appList) {
                JsonObject aJson = new JsonObject();
                aJson.addProperty("id", app.getId());
                aJson.addProperty("candidateName", app.getCandidateName());
                aJson.addProperty("email", app.getEmail());
                aJson.addProperty("phone", app.getPhone());
                aJson.addProperty("resumeUrl", app.getResumeUrl());
                aJson.addProperty("status", app.getStatus());
                aJson.addProperty("appliedDate", app.getAppliedDate());
                aJson.addProperty("userId", app.getUserId());

                // Include rider status from the user entity for rider-specific actions
                User applicantUser = hibernateSession.get(User.class, app.getUserId());
                aJson.addProperty("riderStatus", applicantUser != null && applicantUser.getRiderStatus() != null ? applicantUser.getRiderStatus() : "");

                Job job = hibernateSession.get(Job.class, app.getJobId());
                aJson.addProperty("jobTitle", job != null ? job.getTitle() : "Position");
                applicationsJson.add(aJson);
            }

            // Fetch restaurant registration requests
            List<RestaurantRequest> requestsList = hibernateSession.createQuery("from RestaurantRequest order by id desc", RestaurantRequest.class).list();

            JsonObject stats = new JsonObject();
            stats.addProperty("userCount", userCount);
            stats.addProperty("restaurantCount", restaurantCount);
            stats.addProperty("orderCount", orderCount);
            stats.addProperty("totalRevenue", totalRevenue);
            JsonArray usersJson = new JsonArray();
            for (User listedUser : usersList) {
                usersJson.add(UserResponseUtils.toJson(listedUser));
            }
            stats.add("users", usersJson);
            stats.add("applications", applicationsJson);
            stats.add("restaurantRequests", gson.toJsonTree(requestsList));

            // Fetch jobs
            List<Job> jobsList = hibernateSession.createQuery("from Job order by id desc", Job.class).list();
            stats.add("jobs", gson.toJsonTree(jobsList));

            resp.getWriter().write(stats.toString());

        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to fetch admin stats\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        if (!isSuperAdmin(req)) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Forbidden: Only Super Admins can execute these operations.\"}");
            return;
        }

        try {
            JsonObject requestBody = parseJsonObject(req.getReader());
            if (requestBody == null) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid request payload\"}");
                return;
            }
            String action = getOptionalString(requestBody, "action");
            if (action == null) {
                action = "";
            }

            Transaction tx = null;

            if ("reviewRestaurant".equals(action)) {
                int requestId = requireInt(requestBody, "requestId");
                String status = requireString(requestBody, "status"); // Approved, Rejected
                if (!"Approved".equals(status) && !"Rejected".equals(status)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid status: must be Approved or Rejected\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    
                    RestaurantRequest rr = hibernateSession.get(RestaurantRequest.class, requestId);
                    if (rr != null) {
                        if ("Approved".equalsIgnoreCase(rr.getStatus())) {
                            tx.rollback();
                            resp.setStatus(HttpServletResponse.SC_CONFLICT);
                            resp.getWriter().write("{\"error\":\"Restaurant request has already been approved\"}");
                            return;
                        }
                        rr.setStatus(status);
                        hibernateSession.merge(rr);
                        
                        if ("Approved".equals(status)) {
                            // Onboard restaurant
                            Restaurant r = new Restaurant(
                                rr.getRestaurantName(),
                                rr.getDeliveryTime(),
                                rr.getCuisineType(),
                                rr.getAddress(),
                                4.5f,
                                true,
                                rr.getAdminId(),
                                rr.getImagePath()
                            );

                            // Geocode the restaurant address to get real coordinates
                            double[] coords = geocodeAddress(rr.getAddress());
                            if (coords != null) {
                                r.setLatitude(coords[0]);
                                r.setLongitude(coords[1]);
                                LOGGER.info("[SuperAdmin] Geocoded restaurant '" + rr.getRestaurantName() + "' to: " + coords[0] + ", " + coords[1]);
                            } else {
                                LOGGER.info("[SuperAdmin] Could not geocode address for restaurant '" + rr.getRestaurantName() + "': " + rr.getAddress());
                            }

                            hibernateSession.persist(r);

                            // Force Admin User role to restaurant_admin
                            User adminUser = hibernateSession.get(User.class, rr.getAdminId());
                            if (adminUser != null) {
                                adminUser.setRole("restaurant_admin");
                                hibernateSession.merge(adminUser);

                                String safeUserName = SanitizationUtils.escapeHtml(adminUser.getUserName());
                                String safeRestaurantName = SanitizationUtils.escapeHtml(rr.getRestaurantName());
                                // Send approval email
                                com.app.zingbiteutils.EmailService.sendEmailAsync(
                                    adminUser.getUserID(),
                                    adminUser.getEmail(),
                                    "ZingBite Onboarding Approved! 🍕",
                                    "<h2>Restaurant Onboarding Approved! 🎉</h2>"
                                    + "<p>Dear " + safeUserName + ", we are thrilled to inform you that your restaurant request for <b>" + safeRestaurantName + "</b> has been approved!</p>"
                                    + "<p>Your role has been upgraded to <b>Restaurant Admin</b>. You can now log into your dashboard to add menu items and manage preparation states.</p>"
                                    + "<a href='" + com.app.zingbiteutils.EmailTemplates.getBaseUrl() + "/restaurant-admin' class='btn' style='display:inline-block;padding:12px 24px;background-color:#F7374F;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;'>Go to Dashboard</a>"
                                );
                            }
                        } else {
                            // Send rejection email
                            User adminUser = hibernateSession.get(User.class, rr.getAdminId());
                            if (adminUser != null) {
                                String safeUserName = SanitizationUtils.escapeHtml(adminUser.getUserName());
                                String safeRestaurantName = SanitizationUtils.escapeHtml(rr.getRestaurantName());
                                com.app.zingbiteutils.EmailService.sendEmailAsync(
                                    adminUser.getUserID(),
                                    adminUser.getEmail(),
                                    "Restaurant Onboarding Status Update",
                                    "<h2>Restaurant Onboarding Request Update ❌</h2>"
                                    + "<p>Dear " + safeUserName + ", thank you for your interest in partnering with ZingBite.</p>"
                                    + "<p>Unfortunately, your request to onboard <b>" + safeRestaurantName + "</b> could not be approved at this time as it did not pass our credential verification check.</p>"
                                    + "<p>If you have questions, please reach out to support@zingbite.com.</p>"
                                );
                            }
                        }
                        
                        tx.commit();
                        if ("Approved".equals(status)) {
                            clearRestaurantCache(req);
                        }
                        resp.getWriter().write("{\"success\":true}");
                        // Broadcast approval/rejection event
                        try {
                            JsonObject sseMsg = new JsonObject();
                            sseMsg.addProperty("event", "request_reviewed");
                            sseMsg.addProperty("requestId", requestId);
                            sseMsg.addProperty("status", status);
                            com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:admin_requests", sseMsg.toString());
                            com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("topic:user_orders:" + rr.getAdminId(), sseMsg.toString());
                        } catch (Exception ex) {
                            LOGGER.error("Unexpected servlet error", ex);
                        }
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Restaurant Request not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("addRestaurant".equals(action)) {
                String name = requireString(requestBody, "name");
                String cuisine = requireString(requestBody, "cuisine");
                String address = requireString(requestBody, "address");
                String rawDeliveryTime = getOptionalString(requestBody, "deliveryTime");
                String deliveryTime = rawDeliveryTime != null && !rawDeliveryTime.isBlank() ? rawDeliveryTime.trim() : "30 mins";
                String rawImagePath = getOptionalString(requestBody, "imagePath");
                String imagePath = rawImagePath != null && !rawImagePath.isBlank()
                        ? rawImagePath.trim()
                        : "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop";
                Integer explicitAdminId = getOptionalInt(requestBody, "adminId");
                int adminId = explicitAdminId != null
                        ? explicitAdminId
                        : ((User) req.getSession(false).getAttribute("loggedInUser")).getUserID();

                Restaurant restaurant = new Restaurant(name, deliveryTime, cuisine, address, 4.5f, true, adminId, imagePath);

                // Geocode the restaurant address to get real coordinates
                double[] coords = geocodeAddress(address);
                if (coords != null) {
                    restaurant.setLatitude(coords[0]);
                    restaurant.setLongitude(coords[1]);
                    LOGGER.info("[SuperAdmin] Geocoded new restaurant '" + name + "' to: " + coords[0] + ", " + coords[1]);
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    hibernateSession.persist(restaurant);
                    tx.commit();
                    clearRestaurantCache(req);
                    resp.getWriter().write("{\"success\":true}");
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("addJob".equals(action)) {
                String title = requireString(requestBody, "title");
                String department = requireString(requestBody, "department");
                String location = requireString(requestBody, "location");
                String description = requireString(requestBody, "description");

                Job job = new Job(title, department, location, description, new SimpleDateFormat("MMMM dd, yyyy").format(new Date()));

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    hibernateSession.persist(job);
                    tx.commit();
                    clearJobsCache(req);
                    resp.getWriter().write("{\"success\":true}");
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("toggleJobStatus".equals(action)) {
                int jobId = requireInt(requestBody, "jobId");
                boolean closed = requireBoolean(requestBody, "closed");

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Job job = hibernateSession.get(Job.class, jobId);
                    if (job != null) {
                        job.setClosed(closed);
                        hibernateSession.merge(job);
                        tx.commit();
                        clearJobsCache(req);
                        resp.getWriter().write("{\"success\":true}");
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Job not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("updateApplicationStatus".equals(action)) {
                int appId = requireInt(requestBody, "appId");
                String status = requireString(requestBody, "status");

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    Application app = hibernateSession.get(Application.class, appId);
                    if (app != null) {
                        app.setStatus(status);
                        hibernateSession.merge(app);

                        // Query job title
                        Job job = hibernateSession.get(Job.class, app.getJobId());
                        String jobTitle = job != null ? job.getTitle() : "Position";

                        String subject = "Job Application Update: " + jobTitle;
                        com.app.zingbiteutils.EmailService.sendEmailAsync(
                            app.getUserId(),
                            app.getEmail(),
                            subject,
                            com.app.zingbiteutils.EmailTemplates.applicationStatusUpdate(app.getCandidateName(), jobTitle, status)
                        );

                        // If approved Delivery Rider, elevate role to delivery_partner and set riderStatus to Active
                        if (job != null && ("Delivery Rider".equalsIgnoreCase(job.getTitle()) || job.getTitle().toLowerCase().contains("rider")) && ("Offer Extended".equalsIgnoreCase(status) || "Approved".equalsIgnoreCase(status) || "Offered".equalsIgnoreCase(status))) {
                            User riderUser = hibernateSession.get(User.class, app.getUserId());
                            if (riderUser != null) {
                                riderUser.setRole("delivery_partner");
                                riderUser.setRiderStatus("Active");
                                hibernateSession.merge(riderUser);
                            }
                        }

                        tx.commit();
                        resp.getWriter().write("{\"success\":true}");
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"Application not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("changeRiderStatus".equals(action)) {
                int targetUserId = requireInt(requestBody, "userId");
                String newRiderStatus = requireString(requestBody, "riderStatus"); // Active, Inactive, Suspended
                if (!VALID_RIDER_STATUSES.contains(newRiderStatus)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid rider status\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    User targetUser = hibernateSession.get(User.class, targetUserId);
                    if (targetUser != null) {
                        targetUser.setRiderStatus(newRiderStatus);
                        if ("Active".equalsIgnoreCase(newRiderStatus)) {
                            targetUser.setRole("delivery_partner");
                        } else if ("Inactive".equalsIgnoreCase(newRiderStatus) || "Suspended".equalsIgnoreCase(newRiderStatus)) {
                            if ("delivery_partner".equals(targetUser.getRole())) {
                                targetUser.setRole("customer");
                            }
                        }
                        hibernateSession.merge(targetUser);
                        tx.commit();
                        resp.getWriter().write("{\"success\":true}");
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"User not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

            } else if ("changeUserRole".equals(action)) {
                int targetUserId = requireInt(requestBody, "userId");
                String newRole = requireString(requestBody, "role");
                if (!VALID_ROLES.contains(newRole)) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid role\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    User targetUser = hibernateSession.get(User.class, targetUserId);
                    if (targetUser != null) {
                        targetUser.setRole(newRole);
                        hibernateSession.merge(targetUser);
                        tx.commit();

                        HttpSession session = req.getSession(false);
                        User current = session != null ? (User) session.getAttribute("loggedInUser") : null;
                        if (current != null && current.getUserID() == targetUserId) {
                            current.setRole(newRole);
                            session.setAttribute("loggedInUser", current);
                        }

                        resp.getWriter().write("{\"success\":true}");
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"User not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }
            } else if ("toggleBlockUser".equals(action)) {
                int targetUserId = requireInt(requestBody, "userId");
                HttpSession session = req.getSession(false);
                User current = session != null ? (User) session.getAttribute("loggedInUser") : null;
                if (current != null && current.getUserID() == targetUserId) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Cannot block your own account\"}");
                    return;
                }

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    User targetUser = hibernateSession.get(User.class, targetUserId);
                    if (targetUser != null) {
                        boolean isBlocked = targetUser.getBlocked() != null ? targetUser.getBlocked() : false;
                        targetUser.setBlocked(!isBlocked);
                        hibernateSession.merge(targetUser);
                        tx.commit();

                        JsonObject result = new JsonObject();
                        result.addProperty("success", true);
                        result.addProperty("blocked", !isBlocked);
                        resp.getWriter().write(result.toString());
                    } else {
                        tx.rollback();
                        resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        resp.getWriter().write("{\"error\":\"User not found\"}");
                    }
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }
            } else if ("geocodeRestaurants".equals(action)) {
                // One-time backfill: geocode all restaurants that have NULL coordinates
                int geocoded = 0;
                int failed = 0;

                try (Session hibernateSession = DBUtils.openSession()) {
                    tx = hibernateSession.beginTransaction();
                    String hql = "from Restaurant where latitude is null or longitude is null";
                    Query<Restaurant> query = hibernateSession.createQuery(hql, Restaurant.class);
                    List<Restaurant> restaurants = query.list();

                    for (Restaurant r : restaurants) {
                        if (r.getAddress() != null && !r.getAddress().trim().isEmpty()) {
                            double[] coords = geocodeAddress(r.getAddress());
                            if (coords != null) {
                                r.setLatitude(coords[0]);
                                r.setLongitude(coords[1]);
                                hibernateSession.merge(r);
                                geocoded++;
                                LOGGER.info("[SuperAdmin] Backfill geocoded '" + r.getRestaurantName() + "' → " + coords[0] + ", " + coords[1]);

                                // Rate limit: Nominatim requires 1 request per second
                                try { Thread.sleep(1100); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                            } else {
                                failed++;
                            }
                        } else {
                            failed++;
                        }
                    }
                    tx.commit();
                } catch (Exception e) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw e;
                }

                JsonObject result = new JsonObject();
                result.addProperty("success", true);
                result.addProperty("geocoded", geocoded);
                result.addProperty("failed", failed);
                resp.getWriter().write(result.toString());

            } else {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid action\"}");
            }

        } catch (IllegalArgumentException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            JsonObject err = new JsonObject();
            err.addProperty("error", e.getMessage());
            resp.getWriter().write(err.toString());
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Operation failed\"}");
        }
    }

    /**
     * Geocodes an address string into [latitude, longitude] using the Nominatim API.
     * Returns null if geocoding fails or no results found.
     */
    private double[] geocodeAddress(String address) {
        if (address == null || address.trim().isEmpty()) return null;
        HttpURLConnection conn = null;
        try {
            String encoded = URLEncoder.encode(address.trim(), "UTF-8");
            String apiUrl = "https://nominatim.openstreetmap.org/search?format=json&q=" + encoded + "&limit=1";
            
            conn = (HttpURLConnection) new URL(apiUrl).openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "ZingBite/1.0");
            conn.setRequestProperty("Accept-Language", "en");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);

            if (conn.getResponseCode() == 200) {
                try (InputStreamReader reader = new InputStreamReader(conn.getInputStream(), "UTF-8")) {
                    com.google.gson.JsonArray results = JsonParser.parseReader(reader).getAsJsonArray();
                    if (results.size() > 0) {
                        JsonObject first = results.get(0).getAsJsonObject();
                        double lat = first.get("lat").getAsDouble();
                        double lon = first.get("lon").getAsDouble();
                        return new double[]{lat, lon};
                    }
                }
            }
        } catch (Exception e) {
            LOGGER.warn("[SuperAdmin] Geocoding failed for address '" + address + "': " + e.getMessage());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
        return null;
    }

    private static JsonObject parseJsonObject(BufferedReader reader) {
        try {
            JsonElement parsed = JsonParser.parseReader(reader);
            return parsed != null && parsed.isJsonObject() ? parsed.getAsJsonObject() : null;
        } catch (JsonParseException | IllegalStateException e) {
            return null;
        }
    }

    private static String getOptionalString(JsonObject body, String field) {
        if (!body.has(field) || body.get(field).isJsonNull()) {
            return null;
        }
        JsonElement value = body.get(field);
        if (!value.isJsonPrimitive()) {
            throw new IllegalArgumentException("Invalid field type: " + field);
        }
        return value.getAsString();
    }

    private static String requireString(JsonObject body, String field) {
        String value = getOptionalString(body, field);
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException("Missing or blank required field: " + field);
        }
        return value.trim();
    }

    private static Integer getOptionalInt(JsonObject body, String field) {
        if (!body.has(field) || body.get(field).isJsonNull()) {
            return null;
        }
        JsonElement value = body.get(field);
        if (!value.isJsonPrimitive()) {
            throw new IllegalArgumentException("Invalid field type: " + field);
        }
        try {
            return value.getAsInt();
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid integer field: " + field);
        }
    }

    private static int requireInt(JsonObject body, String field) {
        Integer value = getOptionalInt(body, field);
        if (value == null) {
            throw new IllegalArgumentException("Missing required field: " + field);
        }
        return value;
    }

    private static boolean requireBoolean(JsonObject body, String field) {
        if (!body.has(field) || body.get(field).isJsonNull()) {
            throw new IllegalArgumentException("Missing required field: " + field);
        }
        JsonElement value = body.get(field);
        if (!value.isJsonPrimitive() || !value.getAsJsonPrimitive().isBoolean()) {
            throw new IllegalArgumentException("Invalid boolean field: " + field);
        }
        return value.getAsBoolean();
    }

    private void clearRestaurantCache(HttpServletRequest req) {
        String serviceUrl = com.app.zingbiteutils.AppConfig.get(
                "ZINGBITE_RESTAURANT_SERVICE_URL", "http://localhost:8083");
        HttpURLConnection connection = null;
        try {
            URL url = new URL(serviceUrl + "/api/home?clearCache=true");
            connection = (HttpURLConnection) url.openConnection();
            if (req.getHeader("Cookie") != null) connection.setRequestProperty("Cookie", req.getHeader("Cookie"));
            if (req.getHeader("X-CSRF-Token") != null) connection.setRequestProperty("X-CSRF-Token", req.getHeader("X-CSRF-Token"));
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(2000);
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                LOGGER.warn("[SuperAdmin] Restaurant cache clear returned HTTP " + status);
            }
        } catch (Exception e) {
            LOGGER.warn("[SuperAdmin] Failed to clear restaurant cache: " + e.getMessage());
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private void clearJobsCache(HttpServletRequest req) {
        String serviceUrl = com.app.zingbiteutils.AppConfig.get(
                "ZINGBITE_CAREERS_SERVICE_URL", "http://localhost:8085");
        HttpURLConnection connection = null;
        try {
            URL url = new URL(serviceUrl + "/api/careers");
            connection = (HttpURLConnection) url.openConnection();
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(2000);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");

            // Forward session cookie
            String cookieHeader = req.getHeader("Cookie");
            if (cookieHeader != null) {
                connection.setRequestProperty("Cookie", cookieHeader);
            }
            // Forward CSRF token
            String csrfHeader = req.getHeader("X-CSRF-Token");
            if (csrfHeader != null) {
                connection.setRequestProperty("X-CSRF-Token", csrfHeader);
            }

            // Write JSON payload: {"action": "clearCache"}
            String jsonPayload = "{\"action\":\"clearCache\"}";
            try (java.io.OutputStream os = connection.getOutputStream()) {
                byte[] input = jsonPayload.getBytes("utf-8");
                os.write(input, 0, input.length);
            }

            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                LOGGER.warn("[SuperAdmin] Jobs cache clear returned HTTP " + status);
            }
        } catch (Exception e) {
            LOGGER.warn("[SuperAdmin] Failed to clear jobs cache: " + e.getMessage());
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }
}
