package com.app.zingbiteServlets;

import java.io.BufferedReader;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.*;
import org.hibernate.Session;
import org.hibernate.Transaction;
import com.app.zingbitemodels.*;
import com.app.zingbiteutils.*;
import com.app.zingbiteutils.GroupOrderManager.GroupRoom;
import com.google.gson.*;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.*;

@WebServlet("/api/group-order/*")
public class GroupOrderServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;
    private static final Gson gson = new Gson();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        String pathInfo = req.getPathInfo();
        if ("/details".equals(pathInfo)) {
            getRoomDetails(req, resp);
        } else if ("/bill".equals(pathInfo)) {
            getSplitBill(req, resp);
        } else {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Endpoint not found\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        String pathInfo = req.getPathInfo();
        if ("/create".equals(pathInfo)) {
            createRoom(req, resp);
        } else if ("/join".equals(pathInfo)) {
            joinRoom(req, resp);
        } else if ("/checkout".equals(pathInfo)) {
            checkoutRoom(req, resp);
        } else {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Endpoint not found\"}");
        }
    }

    private void createRoom(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"User must be logged in to create a room\"}");
            return;
        }

        JsonObject body = parseJsonBody(req);
        Integer restaurantId = readIntField(body, "restaurantId");
        if (restaurantId == null || restaurantId <= 0) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing or invalid restaurantId\"}");
            return;
        }

        GroupRoom room = GroupOrderManager.createRoom(restaurantId, user.getUserID());

        JsonObject responseJson = new JsonObject();
        responseJson.addProperty("roomCode", room.roomCode);
        responseJson.addProperty("roomId", room.roomId);
        responseJson.addProperty("success", true);
        resp.getWriter().write(responseJson.toString());
    }

    private void joinRoom(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }

        JsonObject body = parseJsonBody(req);
        String roomCode = readStringField(body, "roomCode");
        if (roomCode == null || roomCode.isBlank()) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing roomCode\"}");
            return;
        }

        GroupRoom room = GroupOrderManager.getRoomByCode(roomCode);
        if (room == null || !room.isActive) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Room not found or inactive\"}");
            return;
        }

        try {
            GroupOrderManager.update(room.roomId, current -> {
                if (!current.isActive) throw new IllegalArgumentException("Room is closed");
                current.participants.add(user.getUserID());
                current.userCarts.putIfAbsent(user.getUserID(), new HashMap<>());
            });
        } catch (IllegalArgumentException | IllegalStateException e) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            JsonObject error = new JsonObject();
            error.addProperty("error", e.getMessage());
            resp.getWriter().write(error.toString());
            return;
        }

        JsonObject responseJson = new JsonObject();
        responseJson.addProperty("success", true);
        responseJson.addProperty("roomId", room.roomId);
        responseJson.addProperty("restaurantId", room.restaurantId);
        resp.getWriter().write(responseJson.toString());
    }

    private void getRoomDetails(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String roomIdStr = req.getParameter("roomId");
        if (roomIdStr == null) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing roomId\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized room access\"}");
            return;
        }

        int roomId;
        try {
            roomId = Integer.parseInt(roomIdStr.trim());
        } catch (NumberFormatException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid roomId\"}");
            return;
        }
        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Room not found\"}");
            return;
        }
        if (!room.participants.contains(user.getUserID())) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Unauthorized room access\"}");
            return;
        }

        JsonObject responseJson = new JsonObject();
        responseJson.addProperty("roomId", room.roomId);
        responseJson.addProperty("roomCode", room.roomCode);
        responseJson.addProperty("restaurantId", room.restaurantId);
        responseJson.addProperty("hostId", room.hostId);

        JsonArray participantsArray = new JsonArray();
        try (Session dbSession = DBUtils.openSession()) {
            for (int userId : room.participants) {
                User u = dbSession.get(User.class, userId);
                if (u != null) {
                    JsonObject p = new JsonObject();
                    p.addProperty("userId", u.getUserID());
                    p.addProperty("username", u.getUserName());
                    participantsArray.add(p);
                }
            }
        }

        responseJson.add("participants", participantsArray);
        resp.getWriter().write(responseJson.toString());
    }

    private void getSplitBill(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String roomIdStr = req.getParameter("roomId");
        if (roomIdStr == null) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing roomId\"}");
            return;
        }

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized room access\"}");
            return;
        }

        int roomId;
        try {
            roomId = Integer.parseInt(roomIdStr.trim());
        } catch (NumberFormatException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid roomId\"}");
            return;
        }
        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Room not found\"}");
            return;
        }
        if (!room.participants.contains(user.getUserID())) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Unauthorized room access\"}");
            return;
        }

        double total = 0.0;
        JsonArray splitsArray = new JsonArray();

        try (Session dbSession = DBUtils.openSession()) {
            for (Map.Entry<Integer, Map<Integer, Integer>> entry : room.userCarts.entrySet()) {
                int userId = entry.getKey();
                Map<Integer, Integer> cartItems = entry.getValue();

                double userSubtotal = 0.0;
                JsonArray itemsArray = new JsonArray();
                for (Map.Entry<Integer, Integer> item : cartItems.entrySet()) {
                    int menuId = item.getKey();
                    int qty = item.getValue();
                    Menu menu = dbSession.get(Menu.class, menuId);
                    if (menu != null) {
                        double itemTotal = menu.getPrice() * qty;
                        userSubtotal += itemTotal;

                        JsonObject io = new JsonObject();
                        io.addProperty("menuId", menuId);
                        io.addProperty("menuName", menu.getMenuName());
                        io.addProperty("price", menu.getPrice());
                        io.addProperty("quantity", qty);
                        io.addProperty("total", itemTotal);
                        itemsArray.add(io);
                    }
                }

                User u = dbSession.get(User.class, userId);
                String username = (u != null) ? u.getUserName() : "User";

                JsonObject split = new JsonObject();
                split.addProperty("userId", userId);
                split.addProperty("userName", username);
                split.addProperty("amount", userSubtotal);
                split.add("items", itemsArray);
                splitsArray.add(split);

                total += userSubtotal;
            }
        }

        JsonObject responseJson = new JsonObject();
        responseJson.addProperty("total", total);
        responseJson.add("splits", splitsArray);
        resp.getWriter().write(responseJson.toString());
    }

    private void checkoutRoom(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Unauthorized\"}");
            return;
        }
        HttpSession session = req.getSession(false);

        JsonObject body = parseJsonBody(req);
        Integer roomIdObj = readIntField(body, "roomId");
        if (roomIdObj == null) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Missing or invalid roomId\"}");
            return;
        }

        int roomId = roomIdObj;
        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            resp.getWriter().write("{\"error\":\"Room not found\"}");
            return;
        }

        if (room.hostId != user.getUserID()) {
            resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
            resp.getWriter().write("{\"error\":\"Only the host can checkout\"}");
            return;
        }

        boolean frozenByUs = false;
        try {
            // Freeze the shared room, then use the ordinary checkout for address and payment selection.
            GroupRoom frozen = GroupOrderManager.update(roomId, current -> {
                if (current.hostId != user.getUserID()) throw new SecurityException("Only the host can checkout");
                if (!current.isActive) throw new IllegalStateException("Room is already checked out");
                current.isActive = false;
            });
            frozenByUs = true;
            Map<Integer, Integer> combined = new TreeMap<>();
            for (var cart : frozen.userCarts.values()) {
                for (var entry : cart.entrySet()) combined.merge(entry.getKey(), entry.getValue(), Math::addExact);
            }
            if (combined.isEmpty()) throw new IllegalArgumentException("Group cart is empty");
            Cart cart = new Cart();
            try (Session db = DBUtils.openSession()) {
                for (var entry : combined.entrySet()) {
                    Menu menu = db.get(Menu.class, entry.getKey());
                    if (menu == null || !menu.isAvailable() || menu.getRestaurant() == null
                            || menu.getRestaurant().getRestaurantId() != frozen.restaurantId
                            || entry.getValue() < 1 || entry.getValue() > 500) {
                        throw new IllegalArgumentException("Invalid group cart item");
                    }
                    cart.addItemToCart(new CartItem(menu.getMenuId(), frozen.restaurantId, menu.getMenuName(), menu.getPrice(), entry.getValue(), 0f));
                }
            }
            session.setAttribute("cart", cart);
            session.setAttribute("restaurantId", frozen.restaurantId);
            session.removeAttribute("couponCode");
            resp.getWriter().write("{\"success\":true,\"checkoutReady\":true}");
        } catch (Exception e) {
            if (frozenByUs) {
                try {
                    GroupOrderManager.update(roomId, current -> current.isActive = true);
                } catch (Exception ignored) {}
            }
            int status = e instanceof SecurityException
                    ? HttpServletResponse.SC_FORBIDDEN
                    : (e instanceof IllegalStateException ? HttpServletResponse.SC_CONFLICT : HttpServletResponse.SC_BAD_REQUEST);
            resp.setStatus(status);
            JsonObject error = new JsonObject();
            error.addProperty("error", e.getMessage());
            resp.getWriter().write(error.toString());
        }
    }

    private Integer readIntField(JsonObject body, String key) {
        if (body == null || !body.has(key) || !body.get(key).isJsonPrimitive()) {
            return null;
        }
        try {
            return body.get(key).getAsInt();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private String readStringField(JsonObject body, String key) {
        if (body == null || !body.has(key) || !body.get(key).isJsonPrimitive()) {
            return null;
        }
        return body.get(key).getAsString();
    }

    private JsonObject parseJsonBody(HttpServletRequest req) {
        try {
            StringBuilder sb = new StringBuilder();
            String line;
            try (BufferedReader reader = req.getReader()) {
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
            }
            return JsonParser.parseString(sb.toString()).getAsJsonObject();
        } catch (Exception e) {
            return null;
        }
    }
}
