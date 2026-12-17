package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.util.*;
import jakarta.websocket.*;
import jakarta.websocket.CloseReason.CloseCodes;
import jakarta.websocket.server.PathParam;
import jakarta.websocket.server.ServerEndpoint;
import jakarta.servlet.http.HttpSession;
import org.hibernate.Session;
import org.springframework.stereotype.Component;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.GroupOrderManager;
import com.app.zingbiteutils.GroupOrderManager.GroupRoom;
import com.google.gson.*;

@ServerEndpoint(value = "/api/ws/group-order/{roomId}/{userId}", configurator = com.app.zingbiteutils.GetHttpSessionConfigurator.class)
@Component
public class GroupOrderWebSocketEndpoint {

    private static final Logger LOGGER = LoggerFactory.getLogger(GroupOrderWebSocketEndpoint.class);

    @OnOpen
    public void onOpen(
        jakarta.websocket.Session session,
        @PathParam("roomId") int roomId,
        @PathParam("userId") int userId
    ) throws IOException {
        LOGGER.info("[GroupWS] Connection attempt: roomId=" + roomId + ", userId=" + userId);

        HttpSession httpSession = (HttpSession) session.getUserProperties().get("httpSession");
        if (httpSession == null) {
            session.close(new CloseReason(CloseCodes.VIOLATED_POLICY, "Unauthorized: Active HTTP session is required."));
            return;
        }

        User loggedInUser = (User) httpSession.getAttribute("loggedInUser");
        if (loggedInUser == null || loggedInUser.getUserID() != userId) {
            session.close(new CloseReason(CloseCodes.VIOLATED_POLICY, "Unauthorized: Session user mismatch."));
            return;
        }

        try (Session dbSession = DBUtils.openSession()) {
            User dbUser = dbSession.get(User.class, userId);
            if (dbUser == null || Boolean.TRUE.equals(dbUser.getBlocked())) {
                session.close(new CloseReason(CloseCodes.VIOLATED_POLICY, "Unauthorized: User account unavailable."));
                return;
            }
        }

        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null || !room.isActive || !room.participants.contains(userId)) {
            session.close(new CloseReason(CloseCodes.VIOLATED_POLICY, "Unauthorized: Not a participant in this room."));
            return;
        }

        com.app.zingbiteutils.OrderEventBroker.SSEListener listener = data -> {
            if (!sendTextSafely(session, data)) {
                throw new IllegalStateException("WebSocket send failed");
            }
        };
        session.getUserProperties().put("groupListener", listener);
        com.app.zingbiteutils.OrderEventBroker.getInstance().addTopicListener("group:" + roomId, listener);
        LOGGER.info("[GroupWS] Client connected successfully: userId=" + userId + ", room=" + roomId);
    }

    @OnClose
    public void onClose(
        jakarta.websocket.Session session,
        @PathParam("roomId") int roomId,
        @PathParam("userId") int userId
    ) {
        Object listener = session.getUserProperties().remove("groupListener");
        if (listener instanceof com.app.zingbiteutils.OrderEventBroker.SSEListener handler) {
            com.app.zingbiteutils.OrderEventBroker.getInstance().removeTopicListener("group:" + roomId, handler);
        }
        LOGGER.info("[GroupWS] Client disconnected: userId=" + userId + ", room=" + roomId);
    }

    @OnError
    public void onError(Throwable t) {
        LOGGER.warn("[GroupWS] WebSocket error: " + t.getMessage());
        LOGGER.error("Unexpected error", t);
    }

    @OnMessage
    public void onMessage(
        String message,
        jakarta.websocket.Session session,
        @PathParam("roomId") int roomId,
        @PathParam("userId") int userId
    ) throws IOException {
        LOGGER.info("[GroupWS] Message received from userId=" + userId + ": " + message);

        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null || !room.isActive || !room.participants.contains(userId)) {
            return;
        }

        JsonObject msgJson;
        try {
            msgJson = JsonParser.parseString(message).getAsJsonObject();
        } catch (Exception e) {
            return;
        }

        String action = msgJson.has("action") ? msgJson.get("action").getAsString() : "";

        try {
            GroupOrderManager.update(roomId, current -> {
                if (!current.isActive || !current.participants.contains(userId)) throw new IllegalArgumentException("Room is closed");
                int menuId = msgJson.get("menuId").getAsInt();
                Map<Integer, Integer> cart = current.userCarts.computeIfAbsent(userId, ignored -> new HashMap<>());
                int quantity = "removeItem".equals(action) ? 0 : msgJson.get("quantity").getAsInt();
                if ("addItem".equals(action)) {
                    if (!isValidQuantity(quantity)) {
                        throw new IllegalArgumentException("Quantity to add must be between 1 and 50");
                    }
                    quantity = Math.addExact(cart.getOrDefault(menuId, 0), quantity);
                } else if (!"updateQuantity".equals(action) && !"removeItem".equals(action)) {
                    throw new IllegalArgumentException("Invalid action");
                }
                if (quantity == 0) {
                    cart.remove(menuId);
                } else {
                    if (!isValidQuantity(quantity) || !isValidMenuForRoom(current, menuId)) throw new IllegalArgumentException("Invalid item or quantity");
                    cart.put(menuId, quantity);
                }
            });
        } catch (Exception e) { sendError(session, "Group cart could not be updated"); return; }

        // Broadcast updated cart to all sessions in the room
        broadcastCartUpdate(roomId);
    }

    private boolean isValidQuantity(int quantity) {
        return quantity >= 1 && quantity <= 50;
    }

    private boolean isValidMenuForRoom(GroupRoom room, int menuId) {
        try (Session dbSession = DBUtils.openSession()) {
            Menu menu = dbSession.get(Menu.class, menuId);
            return menu != null
                    && menu.isAvailable()
                    && menu.getRestaurant() != null
                    && menu.getRestaurant().getRestaurantId() == room.restaurantId;
        }
    }

    private void sendError(jakarta.websocket.Session session, String message) {
        JsonObject error = new JsonObject();
        error.addProperty("error", message);
        sendTextSafely(session, error.toString());
    }

    private boolean sendTextSafely(jakarta.websocket.Session session, String payload) {
        synchronized (session) {
            if (!session.isOpen()) {
                return true;
            }
            try {
                session.getBasicRemote().sendText(payload);
                return true;
            } catch (IOException ioEx) {
                LOGGER.warn("[GroupWS] Failed to send WebSocket message: {}", ioEx.getMessage());
                return false;
            }
        }
    }

    private void broadcastCartUpdate(int roomId) {
        GroupRoom room = GroupOrderManager.getRoomById(roomId);
        if (room == null) return;

        JsonArray itemsArray = new JsonArray();
        try (Session dbSession = DBUtils.openSession()) {
            for (Map.Entry<Integer, Map<Integer, Integer>> entry : room.userCarts.entrySet()) {
                int userId = entry.getKey();
                Map<Integer, Integer> cart = entry.getValue();

                User u = dbSession.get(User.class, userId);
                String username = (u != null) ? u.getUserName() : "User";

                for (Map.Entry<Integer, Integer> item : cart.entrySet()) {
                    int menuId = item.getKey();
                    int qty = item.getValue();
                    Menu menu = dbSession.get(Menu.class, menuId);
                    if (menu != null) {
                        JsonObject io = new JsonObject();
                        io.addProperty("menuId", menuId);
                        io.addProperty("itemId", menuId); // cover both menuId and itemId
                        io.addProperty("itemName", menu.getMenuName());
                        io.addProperty("menuName", menu.getMenuName());
                        io.addProperty("price", menu.getPrice());
                        io.addProperty("quantity", qty);
                        io.addProperty("userId", userId);
                        io.addProperty("userName", username);
                        itemsArray.add(io);
                    }
                }
            }
        }

        JsonObject updateJson = new JsonObject();
        updateJson.addProperty("type", "cart_update");
        updateJson.add("items", itemsArray);

        com.app.zingbiteutils.OrderEventBroker.getInstance().broadcastTopicUpdate("group:" + roomId, updateJson.toString());
    }
}
