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
                } catch (NumberFormatException invalidOrderId) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid orderId\"}");
                    return;
                }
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
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");
        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(401);
            resp.getWriter().write("{\"error\":\"Please log in\"}");
            return;
        }
        try {
            com.google.gson.JsonElement parsedBody = JsonParser.parseReader(req.getReader());
            if (parsedBody == null || !parsedBody.isJsonObject()) {
                throw new IllegalArgumentException("Request body must be a JSON object");
            }
            JsonObject input = parsedBody.getAsJsonObject();
            if (!input.has("action") || !input.get("action").isJsonPrimitive()
                    || !"createOrder".equals(input.get("action").getAsString())) {
                throw new IllegalArgumentException("Invalid action");
            }
            HttpSession session = req.getSession(false);
            if (session != null) {
                if ((!input.has("restaurantId") || input.get("restaurantId").isJsonNull())
                        && session.getAttribute("restaurantId") instanceof Integer restId) {
                    input.addProperty("restaurantId", restId);
                }
                if ((!input.has("couponCode") || input.get("couponCode").isJsonNull())
                        && session.getAttribute("couponCode") != null) {
                    input.addProperty("couponCode", session.getAttribute("couponCode").toString());
                }
                if (com.app.zingbiteutils.PaymentService.isPaymentTestMode()
                        && (!input.has("mockWeather") || input.get("mockWeather").isJsonNull())
                        && session.getAttribute("mockWeather") != null) {
                    input.addProperty("mockWeather", session.getAttribute("mockWeather").toString());
                }
            }
            resp.getWriter().write(com.app.zingbiteutils.CheckoutService.create(user.getUserID(), input).toString());
        } catch (Exception e) {
            boolean invalid = e instanceof IllegalArgumentException || e instanceof IllegalStateException
                    || e instanceof ArithmeticException || e instanceof NullPointerException
                    || e instanceof com.google.gson.JsonParseException || e instanceof UnsupportedOperationException;
            resp.setStatus(e instanceof SecurityException ? 403 : invalid ? 400 : 502);
            JsonObject error = new JsonObject();
            error.addProperty("error", invalid ? "Invalid checkout request: " + e.getMessage() : "Checkout could not be completed; retry with the same requestId");
            resp.getWriter().write(error.toString());
            if (!invalid) LOGGER.error("Checkout failed", e);
        }
    }
}
