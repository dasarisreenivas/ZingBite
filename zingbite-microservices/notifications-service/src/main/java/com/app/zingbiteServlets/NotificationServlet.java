package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.util.List;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.hibernate.Session;
import org.hibernate.Transaction;
import com.app.zingbitedao.NotificationDAO;
import com.app.zingbitedaoimpl.NotificationDAOImplementation;
import com.app.zingbitemodels.Notification;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/notifications")
public class NotificationServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(NotificationServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireAuthenticated(request);
        if (user == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.getWriter().write("{\"error\":\"Please log in to view notifications\"}");
            return;
        }

        try {
            NotificationDAO notificationDAO = new NotificationDAOImplementation();
            List<Notification> list = notificationDAO.getNotificationsByUser(user.getUserID());
            int unreadCount = notificationDAO.getUnreadCount(user.getUserID());

            JsonObject result = new JsonObject();
            Gson gson = new Gson();
            result.add("notifications", gson.toJsonTree(list));
            result.addProperty("unreadCount", unreadCount);

            response.getWriter().write(result.toString());
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            response.getWriter().write("{\"error\":\"An error occurred while fetching notifications\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireAuthenticated(request);
        if (user == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.getWriter().write("{\"error\":\"Please log in to modify notifications\"}");
            return;
        }

        JsonObject jsonResponse = new JsonObject();
        try {
            String rawBody = readRequestBody(request);
            JsonObject requestBody = null;
            if (!rawBody.isBlank()) {
                JsonElement parsed = JsonParser.parseString(rawBody);
                if (parsed == null || !parsed.isJsonObject()) {
                    response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    response.getWriter().write("{\"error\":\"Invalid JSON request body\"}");
                    return;
                }
                requestBody = parsed.getAsJsonObject();
            }

            if (requestBody != null && requestBody.has("notificationId")) {
                if (requestBody.get("notificationId").isJsonNull()) {
                    response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    response.getWriter().write("{\"error\":\"Invalid notificationId\"}");
                    return;
                }
                int notificationId = requestBody.get("notificationId").getAsInt();
                if (notificationId <= 0) {
                    response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    response.getWriter().write("{\"error\":\"notificationId must be a positive integer\"}");
                    return;
                }
                Transaction tx = null;
                try (Session dbSession = DBUtils.openSession()) {
                    Notification notification = dbSession.get(Notification.class, notificationId);
                    if (notification == null) {
                        response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                        response.getWriter().write("{\"error\":\"Notification not found\"}");
                        return;
                    }
                    if (notification.getUserId() != user.getUserID()) {
                        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        response.getWriter().write("{\"error\":\"Forbidden: You do not own this notification\"}");
                        return;
                    }
                    tx = dbSession.beginTransaction();
                    notification.setStatus("READ");
                    dbSession.merge(notification);
                    tx.commit();
                    jsonResponse.addProperty("success", true);
                    jsonResponse.addProperty("message", "Notification marked as read");
                } catch (Exception dbEx) {
                    if (tx != null && tx.isActive()) tx.rollback();
                    throw dbEx;
                }
            } else {
                // Default: mark all as read for the authenticated user
                NotificationDAO notificationDAO = new NotificationDAOImplementation();
                boolean updated = notificationDAO.markAllAsRead(user.getUserID());
                if (updated) {
                    jsonResponse.addProperty("success", true);
                    jsonResponse.addProperty("message", "All notifications marked as read");
                } else {
                    response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                    jsonResponse.addProperty("error", "Failed to update notifications");
                }
            }
            response.getWriter().write(jsonResponse.toString());
        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException | NumberFormatException e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            jsonResponse.addProperty("error", "Invalid notification request");
            response.getWriter().write(jsonResponse.toString());
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            jsonResponse.addProperty("error", "An error occurred while updating notifications");
            response.getWriter().write(jsonResponse.toString());
        }
    }

    private static String readRequestBody(HttpServletRequest request) throws IOException {
        StringBuilder sb = new StringBuilder();
        BufferedReader reader = request.getReader();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line);
        }
        return sb.toString();
    }
}