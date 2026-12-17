package com.app.zingbiteServlets;

import java.io.IOException;
import java.util.Date;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.StockRequest;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.OrderEventBroker;
import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@WebServlet("/api/stock-requests")
public class StockRequestServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;
    private static final Logger LOGGER = LoggerFactory.getLogger(StockRequestServlet.class);
    private static final Gson GSON = new Gson();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in to view quantity requests.\"}");
            return;
        }

        try (Session hibernateSession = DBUtils.openSession()) {
            if ("restaurant_admin".equals(user.getRole())) {
                String rHql = "from Restaurant where adminId = :adminId";
                Restaurant restaurant = hibernateSession.createQuery(rHql, Restaurant.class)
                        .setParameter("adminId", user.getUserID())
                        .uniqueResult();

                if (restaurant == null) {
                    resp.getWriter().write("{\"requests\":[]}");
                    return;
                }

                String sHql = "from StockRequest where restaurantId = :restaurantId order by id desc";
                List<StockRequest> requests = hibernateSession.createQuery(sHql, StockRequest.class)
                        .setParameter("restaurantId", restaurant.getRestaurantId())
                        .list();

                JsonObject result = new JsonObject();
                result.add("requests", GSON.toJsonTree(requests));
                resp.getWriter().write(result.toString());
            } else {
                // Customer requests: only active in-flight requests (PENDING, APPROVED)
                String sHql = "from StockRequest where customerId = :customerId and status in ('PENDING', 'APPROVED') order by id desc";
                List<StockRequest> requests = hibernateSession.createQuery(sHql, StockRequest.class)
                        .setParameter("customerId", user.getUserID())
                        .list();

                JsonObject result = new JsonObject();
                result.add("requests", GSON.toJsonTree(requests));
                resp.getWriter().write(result.toString());
            }
        } catch (Exception e) {
            LOGGER.error("Error fetching stock requests", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to load quantity requests.\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in to perform this action.\"}");
            return;
        }

        JsonObject requestBody;
        try {
            JsonElement parsed = JsonParser.parseReader(req.getReader());
            if (parsed == null || !parsed.isJsonObject()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid JSON request.\"}");
                return;
            }
            requestBody = parsed.getAsJsonObject();
        } catch (Exception e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid JSON request.\"}");
            return;
        }

        String action = requestBody.has("action") && !requestBody.get("action").isJsonNull()
                ? requestBody.get("action").getAsString().trim() : "create";

        if ("create".equalsIgnoreCase(action)) {
            handleCreateRequest(user, requestBody, resp);
        } else if ("approve".equalsIgnoreCase(action) || "accept".equalsIgnoreCase(action)) {
            handleApproveRequest(user, requestBody, resp);
        } else if ("reject".equalsIgnoreCase(action)) {
            handleRejectRequest(user, requestBody, resp);
        } else {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            JsonObject err = new JsonObject();
            err.addProperty("error", "Unknown action: " + action);
            resp.getWriter().write(err.toString());
        }
    }

    private void handleCreateRequest(User user, JsonObject requestBody, HttpServletResponse resp) throws IOException {
        if (!requestBody.has("menuItemId") || requestBody.get("menuItemId").isJsonNull()
                || !requestBody.has("requestedQuantity") || requestBody.get("requestedQuantity").isJsonNull()) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing menuItemId or requestedQuantity.\"}");
            return;
        }

        int menuItemId;
        int requestedQuantity;
        try {
            menuItemId = requestBody.get("menuItemId").getAsInt();
            requestedQuantity = requestBody.get("requestedQuantity").getAsInt();
        } catch (RuntimeException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"menuItemId and requestedQuantity must be integers.\"}");
            return;
        }

        if (menuItemId <= 0) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid menuItemId.\"}");
            return;
        }

        if (requestedQuantity <= 0 || requestedQuantity > 500) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Requested quantity must be between 1 and 500.\"}");
            return;
        }

        Transaction tx = null;
        try (Session hibernateSession = DBUtils.openSession()) {
            Menu menu = hibernateSession.get(Menu.class, menuItemId);
            if (menu == null || menu.getRestaurant() == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                resp.getWriter().write("{\"error\":\"Menu item not found.\"}");
                return;
            }

            int availableQuantity = Math.max(0, menu.getQuantity());
            if (requestedQuantity <= availableQuantity) {
                JsonObject res = new JsonObject();
                res.addProperty("requestNotRequired", true);
                res.addProperty("availableQuantity", availableQuantity);
                res.addProperty("requestedQuantity", requestedQuantity);
                res.addProperty("message", "Requested quantity is available in stock.");
                resp.getWriter().write(res.toString());
                return;
            }

            int additionalQuantity = requestedQuantity - availableQuantity;
            int restaurantId = menu.getRestaurant().getRestaurantId();
            String customerName = user.getUserName() != null && !user.getUserName().trim().isEmpty() ? user.getUserName() : user.getEmail();

            // Check if there is an existing PENDING request for this user and item
            String checkHql = "from StockRequest where customerId = :customerId and menuItemId = :menuItemId and status = 'PENDING'";
            StockRequest existing = hibernateSession.createQuery(checkHql, StockRequest.class)
                    .setParameter("customerId", user.getUserID())
                    .setParameter("menuItemId", menuItemId)
                    .uniqueResult();

            tx = hibernateSession.beginTransaction();
            StockRequest savedRequest;

            if (existing != null) {
                existing.setRequestedQuantity(requestedQuantity);
                existing.setAvailableQuantity(availableQuantity);
                existing.setAdditionalQuantity(additionalQuantity);
                existing.setUpdatedAt(new Date());
                hibernateSession.merge(existing);
                savedRequest = existing;
            } else {
                savedRequest = new StockRequest(
                        user.getUserID(),
                        customerName,
                        restaurantId,
                        menuItemId,
                        menu.getMenuName(),
                        requestedQuantity,
                        availableQuantity,
                        additionalQuantity
                );
                hibernateSession.persist(savedRequest);
            }
            tx.commit();

            // Broadcast SSE to restaurant admin
            try {
                JsonObject sseMsg = new JsonObject();
                sseMsg.addProperty("event", "new_stock_request");
                sseMsg.addProperty("requestId", savedRequest.getId());
                sseMsg.addProperty("customerId", user.getUserID());
                sseMsg.addProperty("customerName", customerName);
                sseMsg.addProperty("restaurantId", restaurantId);
                sseMsg.addProperty("menuItemId", menuItemId);
                sseMsg.addProperty("menuItemName", menu.getMenuName());
                sseMsg.addProperty("requestedQuantity", requestedQuantity);
                sseMsg.addProperty("availableQuantity", availableQuantity);
                sseMsg.addProperty("additionalQuantity", additionalQuantity);
                sseMsg.addProperty("status", "PENDING");
                OrderEventBroker.getInstance().broadcastTopicUpdate("topic:restaurant_orders:" + restaurantId, sseMsg.toString());
            } catch (Exception sseEx) {
                LOGGER.warn("Failed to broadcast new stock request SSE", sseEx);
            }

            JsonObject responseJson = new JsonObject();
            responseJson.addProperty("success", true);
            responseJson.addProperty("message", "Quantity request submitted to restaurant admin.");
            responseJson.add("stockRequest", GSON.toJsonTree(savedRequest));
            resp.getWriter().write(responseJson.toString());

        } catch (Exception e) {
            if (tx != null && tx.isActive()) tx.rollback();
            LOGGER.error("Failed to create quantity request", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to create quantity request.\"}");
        }
    }

    private void handleApproveRequest(User user, JsonObject requestBody, HttpServletResponse resp) throws IOException {
        if (!"restaurant_admin".equals(user.getRole()) && !"super_admin".equals(user.getRole())) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Only restaurant admin can approve requests.\"}");
            return;
        }

        if (!requestBody.has("requestId") || requestBody.get("requestId").isJsonNull()) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing requestId.\"}");
            return;
        }

        int requestId;
        try {
            requestId = requestBody.get("requestId").getAsInt();
        } catch (RuntimeException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"requestId must be an integer.\"}");
            return;
        }
        if (requestId <= 0) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid requestId.\"}");
            return;
        }

        Transaction tx = null;
        try (Session hibernateSession = DBUtils.openSession()) {
            StockRequest stockReq = hibernateSession.get(StockRequest.class, requestId);
            if (stockReq == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                resp.getWriter().write("{\"error\":\"Quantity request not found.\"}");
                return;
            }

            // Verify restaurant ownership
            if ("restaurant_admin".equals(user.getRole())) {
                String rHql = "from Restaurant where adminId = :adminId";
                Restaurant restaurant = hibernateSession.createQuery(rHql, Restaurant.class)
                        .setParameter("adminId", user.getUserID())
                        .uniqueResult();
                if (restaurant == null || restaurant.getRestaurantId() != stockReq.getRestaurantId()) {
                    resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    resp.getWriter().write("{\"error\":\"Unauthorized to approve request for this restaurant.\"}");
                    return;
                }
            }

            if (!"PENDING".equalsIgnoreCase(stockReq.getStatus())) {
                resp.setStatus(HttpServletResponse.SC_CONFLICT);
                resp.getWriter().write("{\"error\":\"Quantity request has already been processed.\"}");
                return;
            }

            Menu menu = hibernateSession.get(Menu.class, stockReq.getMenuItemId());
            if (menu == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                resp.getWriter().write("{\"error\":\"Menu item not found.\"}");
                return;
            }

            tx = hibernateSession.beginTransaction();
            stockReq.setStatus("APPROVED");
            stockReq.setUpdatedAt(new Date());
            hibernateSession.merge(stockReq);
            tx.commit();

            // Broadcast SSE to user and restaurant
            try {
                JsonObject sseMsg = new JsonObject();
                sseMsg.addProperty("event", "stock_request_updated");
                sseMsg.addProperty("requestId", stockReq.getId());
                sseMsg.addProperty("customerId", stockReq.getCustomerId());
                sseMsg.addProperty("restaurantId", stockReq.getRestaurantId());
                sseMsg.addProperty("menuItemId", stockReq.getMenuItemId());
                sseMsg.addProperty("menuItemName", stockReq.getMenuItemName());
                sseMsg.addProperty("requestedQuantity", stockReq.getRequestedQuantity());
                sseMsg.addProperty("status", "APPROVED");

                OrderEventBroker.getInstance().broadcastTopicUpdate("topic:user_orders:" + stockReq.getCustomerId(), sseMsg.toString());
                OrderEventBroker.getInstance().broadcastTopicUpdate("topic:restaurant_orders:" + stockReq.getRestaurantId(), sseMsg.toString());
            } catch (Exception sseEx) {
                LOGGER.warn("Failed to broadcast approval SSE", sseEx);
            }

            JsonObject responseJson = new JsonObject();
            responseJson.addProperty("success", true);
            responseJson.addProperty("status", "APPROVED");
            responseJson.add("stockRequest", GSON.toJsonTree(stockReq));
            resp.getWriter().write(responseJson.toString());

        } catch (Exception e) {
            if (tx != null && tx.isActive()) tx.rollback();
            LOGGER.error("Failed to approve quantity request", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to approve quantity request.\"}");
        }
    }

    private void handleRejectRequest(User user, JsonObject requestBody, HttpServletResponse resp) throws IOException {
        if (!"restaurant_admin".equals(user.getRole()) && !"super_admin".equals(user.getRole())) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Only restaurant admin can reject requests.\"}");
            return;
        }

        if (!requestBody.has("requestId") || requestBody.get("requestId").isJsonNull()) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing requestId.\"}");
            return;
        }

        int requestId;
        try {
            requestId = requestBody.get("requestId").getAsInt();
        } catch (RuntimeException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"requestId must be an integer.\"}");
            return;
        }
        if (requestId <= 0) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid requestId.\"}");
            return;
        }

        Transaction tx = null;
        try (Session hibernateSession = DBUtils.openSession()) {
            StockRequest stockReq = hibernateSession.get(StockRequest.class, requestId);
            if (stockReq == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                resp.getWriter().write("{\"error\":\"Quantity request not found.\"}");
                return;
            }

            // Verify restaurant ownership
            if ("restaurant_admin".equals(user.getRole())) {
                String rHql = "from Restaurant where adminId = :adminId";
                Restaurant restaurant = hibernateSession.createQuery(rHql, Restaurant.class)
                        .setParameter("adminId", user.getUserID())
                        .uniqueResult();
                if (restaurant == null || restaurant.getRestaurantId() != stockReq.getRestaurantId()) {
                    resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    resp.getWriter().write("{\"error\":\"Unauthorized to reject request for this restaurant.\"}");
                    return;
                }
            }

            if (!"PENDING".equalsIgnoreCase(stockReq.getStatus())) {
                resp.setStatus(HttpServletResponse.SC_CONFLICT);
                resp.getWriter().write("{\"error\":\"Quantity request has already been processed.\"}");
                return;
            }

            tx = hibernateSession.beginTransaction();
            stockReq.setStatus("REJECTED");
            stockReq.setUpdatedAt(new Date());
            hibernateSession.merge(stockReq);
            tx.commit();

            // Broadcast SSE to user and restaurant
            try {
                JsonObject sseMsg = new JsonObject();
                sseMsg.addProperty("event", "stock_request_updated");
                sseMsg.addProperty("requestId", stockReq.getId());
                sseMsg.addProperty("customerId", stockReq.getCustomerId());
                sseMsg.addProperty("restaurantId", stockReq.getRestaurantId());
                sseMsg.addProperty("menuItemId", stockReq.getMenuItemId());
                sseMsg.addProperty("menuItemName", stockReq.getMenuItemName());
                sseMsg.addProperty("requestedQuantity", stockReq.getRequestedQuantity());
                sseMsg.addProperty("status", "REJECTED");

                OrderEventBroker.getInstance().broadcastTopicUpdate("topic:user_orders:" + stockReq.getCustomerId(), sseMsg.toString());
                OrderEventBroker.getInstance().broadcastTopicUpdate("topic:restaurant_orders:" + stockReq.getRestaurantId(), sseMsg.toString());
            } catch (Exception sseEx) {
                LOGGER.warn("Failed to broadcast rejection SSE", sseEx);
            }

            JsonObject responseJson = new JsonObject();
            responseJson.addProperty("success", true);
            responseJson.addProperty("status", "REJECTED");
            responseJson.add("stockRequest", GSON.toJsonTree(stockReq));
            resp.getWriter().write(responseJson.toString());

        } catch (Exception e) {
            if (tx != null && tx.isActive()) tx.rollback();
            LOGGER.error("Failed to reject quantity request", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to reject quantity request.\"}");
        }
    }
}
