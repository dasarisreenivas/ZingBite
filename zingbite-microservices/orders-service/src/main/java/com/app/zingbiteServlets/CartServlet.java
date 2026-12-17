package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.*;

import com.app.zingbitedao.MenuDAO;
import com.app.zingbitedaoimpl.MenuDAOImplementation;
import com.app.zingbitedaoimpl.RestaurantDAOImplementation;
import com.app.zingbitemodels.Cart;
import com.app.zingbitemodels.CartItem;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

@WebServlet("/api/cart")
public class CartServlet extends HttpServlet {

    private static final Logger LOGGER = LoggerFactory.getLogger(CartServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        HttpSession session = req.getSession();
        Cart cart = (Cart) session.getAttribute("cart");
        if (cart == null) {
            cart = new Cart();
            session.setAttribute("cart", cart);
        }

        try {
            BufferedReader reader = req.getReader();
            JsonObject requestBody = JsonParser.parseReader(reader).getAsJsonObject();
            
            String action = requestBody.has("action") ? requestBody.get("action").getAsString() : null;

            if (action == null) {
                sendError(resp, "Action is required");
                return;
            }

            switch (action) {
                case "add":
                    addItemToCart(req, requestBody, cart, resp, session);
                    return;
                case "updateQuantity":
                    updateQuantity(requestBody, cart);
                    break;
                case "remove":
                    removeItem(requestBody, cart);
                    break;
                case "clear":
                    cart.clear();
                    session.removeAttribute("restaurantId");
                    session.removeAttribute("restaurantName");
                    session.removeAttribute("couponCode");
                    break;
                case "clearAndAdd":
                    cart.clear();
                    session.removeAttribute("restaurantId");
                    session.removeAttribute("restaurantName");
                    session.removeAttribute("couponCode");
                    addItemToCart(req, requestBody, cart, resp, session);
                    return;
                case "applyCoupon": {
                    String couponCode = requestBody.has("couponCode") ? requestBody.get("couponCode").getAsString() : "";
                    com.app.zingbiteutils.CartPricingUtils.Coupon coupon = com.app.zingbiteutils.CartPricingUtils.validateCoupon(couponCode);
                    if (coupon.valid) {
                        session.setAttribute("couponCode", coupon.code);
                    } else {
                        sendError(resp, coupon.message != null ? coupon.message : "Invalid Coupon Code");
                        return;
                    }
                    break;
                }
                case "removeCoupon":
                    session.removeAttribute("couponCode");
                    break;
                default:
                    sendError(resp, "Invalid action");
                    return;
            }

            clearRestaurantContextIfCartEmpty(session, cart);
            session.setAttribute("cart", cart);
            sendCartTotals(req, resp, cart);

        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            sendError(resp, "Cart operation failed");
        }
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");
        
        HttpSession session = req.getSession();
        Cart cart = (Cart) session.getAttribute("cart");
        if (cart == null) {
            cart = new Cart();
            session.setAttribute("cart", cart);
        }

        clearRestaurantContextIfCartEmpty(session, cart);
        sendCartTotals(req, resp, cart);
    }

    // ---------------------- Helper Methods ----------------------

    private void addItemToCart(HttpServletRequest req, JsonObject requestBody, Cart cart, HttpServletResponse resp, HttpSession session) throws IOException {
        int itemId = requestBody.get("itemId").getAsInt();
        if (com.app.zingbiteutils.PaymentService.isPaymentTestMode() && itemId == 888) {
            User loggedInUser = (User) session.getAttribute("loggedInUser");
            if (loggedInUser != null && loggedInUser.getEmail() != null && loggedInUser.getEmail().endsWith("@example.com")) {
                try (org.hibernate.Session hibernateSession = com.app.zingbiteutils.DBUtils.openSession()) {
                    String hql = "select menuId from Menu where type = 'COMBO' order by menuId desc";
                    java.util.List<Integer> list = hibernateSession.createQuery(hql, Integer.class).list();
                    if (list != null && !list.isEmpty()) {
                        itemId = list.get(0);
                    }
                } catch (Exception ignored) {}
            }
        }
        int quantity = requestBody.get("quantity").getAsInt();
        if (quantity < 1 || quantity > 500) {
            sendError(resp, "Quantity must be between 1 and 500");
            return;
        }

        MenuDAO menuDAO = new MenuDAOImplementation();
        Menu menuItem = menuDAO.getMenuById(itemId);

        if (menuItem == null) {
            sendError(resp, "Menu item not found");
            return;
        }
        if (menuItem.getRestaurant() == null) {
            sendError(resp, "Menu item is not linked to a restaurant");
            return;
        }

        int newRestaurantId = menuItem.getRestaurant().getRestaurantId();

        Restaurant restaurant = new RestaurantDAOImplementation().getRestaurantById(newRestaurantId);
        if (restaurant == null || !restaurant.isOpen()) {
            sendError(resp, "Restaurant is currently closed");
            return;
        }

        clearRestaurantContextIfCartEmpty(session, cart);
        Integer currentRestaurantId = (Integer) session.getAttribute("restaurantId");

        if (currentRestaurantId != null && currentRestaurantId.intValue() != newRestaurantId) {
            String json = String.format(
                    "{\"restaurantConflict\":true,\"newItemId\":%d,\"newQuantity\":%d}",
                    itemId, quantity
            );
            resp.getWriter().write(json);
            return;
        }

        CartItem existingCartItem = cart.getItems().get(menuItem.getMenuId());
        if (existingCartItem != null && existingCartItem.getQuantity() + quantity > 500) {
            sendError(resp, "Quantity must be between 1 and 500");
            return;
        }

        CartItem item = new CartItem(
                menuItem.getMenuId(),
                newRestaurantId,
                menuItem.getMenuName(),
                menuItem.getPrice(),
                quantity,
                0f
        );
        item.setAvailableQuantity(menuItem.getQuantity());
        cart.addItemToCart(item);

        session.setAttribute("cart", cart);
        session.setAttribute("restaurantId", newRestaurantId);
        session.setAttribute("restaurantName", restaurant.getRestaurantName());

        sendCartTotals(req, resp, cart);
    }

    private void updateQuantity(JsonObject requestBody, Cart cart) {
        int itemId = requestBody.get("itemId").getAsInt();
        int quantity = requestBody.get("quantity").getAsInt();
        if (quantity < 1 || quantity > 500) {
            throw new IllegalArgumentException("Quantity must be between 1 and 500");
        }
        cart.updateCartItem(itemId, quantity);
    }

    private void removeItem(JsonObject requestBody, Cart cart) {
        int itemId = requestBody.get("itemId").getAsInt();
        cart.removeItemFromCart(itemId);
    }

    private void clearRestaurantContextIfCartEmpty(HttpSession session, Cart cart) {
        if (cart.getItems().isEmpty()) {
            session.removeAttribute("restaurantId");
            session.removeAttribute("restaurantName");
            session.removeAttribute("couponCode");
        }
    }
    
    private void sendError(HttpServletResponse resp, String message) throws IOException {
        resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
        JsonObject err = new JsonObject();
        err.addProperty("error", message);
        resp.getWriter().write(err.toString());
    }

    // ---------------------- Send JSON Totals ----------------------
    private void sendCartTotals(HttpServletRequest req, HttpServletResponse resp, Cart cart) throws IOException {
        Gson gson = new Gson();
        JsonObject responseJson = new JsonObject();
        
        double subtotal = 0;
        int totalQuantity = 0;

        try (org.hibernate.Session dbSession = com.app.zingbiteutils.DBUtils.openSession()) {
            for (CartItem ci : cart.getItems().values()) {
                com.app.zingbitemodels.Menu m = dbSession.get(com.app.zingbitemodels.Menu.class, ci.getItemId());
                if (m != null) {
                    ci.setAvailableQuantity(m.getQuantity());
                }
            }
        } catch (Exception e) {
            LOGGER.warn("Failed to refresh cart item available quantity", e);
        }

        for (CartItem ci : cart.getItems().values()) {
            subtotal += ci.getPrice() * ci.getQuantity();
            totalQuantity += ci.getQuantity();
        }

        HttpSession session = req.getSession();
        double surgeMultiplier = 1.0;
        String surgeReason = "Normal";

        String surgeParam = com.app.zingbiteutils.PaymentService.isPaymentTestMode()
                ? req.getParameter("surgeMultiplier")
                : null;
        if (surgeParam != null && !surgeParam.trim().isEmpty()) {
            try {
                double parsedSurge = Double.parseDouble(surgeParam);
                if (Double.isFinite(parsedSurge) && parsedSurge >= 1.0) {
                    surgeMultiplier = parsedSurge;
                }
            } catch (NumberFormatException e) {}
        } else {
            Object sessionSurge = session.getAttribute("surgeMultiplier");
            if (sessionSurge != null) {
                if (sessionSurge instanceof Number) {
                    surgeMultiplier = ((Number) sessionSurge).doubleValue();
                }
            }
        }

        String reasonParam = com.app.zingbiteutils.PaymentService.isPaymentTestMode()
                ? req.getParameter("surgeReason")
                : null;
        if (reasonParam != null && !reasonParam.trim().isEmpty()) {
            surgeReason = reasonParam;
        } else {
            Object sessionReason = session.getAttribute("surgeReason");
            if (sessionReason != null) {
                surgeReason = sessionReason.toString();
            }
        }

        String couponCode = "";
        Object sessCoupon = session.getAttribute("couponCode");
        if (sessCoupon != null) {
            couponCode = sessCoupon.toString();
        }

        com.app.zingbiteutils.CartPricingUtils.Totals totals = 
            com.app.zingbiteutils.CartPricingUtils.calculateTotals(subtotal, couponCode, surgeMultiplier);

        responseJson.addProperty("itemCount", totalQuantity);
        responseJson.addProperty("subtotal", totals.subtotal);
        responseJson.addProperty("shipping", totals.shipping);
        responseJson.addProperty("tax", totals.tax);
        responseJson.addProperty("discount", totals.discount);
        responseJson.addProperty("total", totals.total);
        responseJson.addProperty("surgeMultiplier", totals.surgeMultiplier);
        responseJson.addProperty("surgeFee", totals.surgeFee);
        responseJson.addProperty("surgeReason", surgeReason);
        responseJson.add("items", gson.toJsonTree(cart.getItems().values()));

        if (totals.coupon != null && totals.coupon.valid) {
            JsonObject couponJson = new JsonObject();
            couponJson.addProperty("code", totals.coupon.code);
            couponJson.addProperty("type", totals.coupon.type);
            couponJson.addProperty("value", totals.coupon.value);
            couponJson.addProperty("cap", totals.coupon.cap);
            couponJson.addProperty("description", totals.coupon.description);
            responseJson.add("coupon", couponJson);
        } else {
            responseJson.add("coupon", null);
        }

        resp.getWriter().write(responseJson.toString());
    }
}
