package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.servlet.AsyncContext;
import jakarta.servlet.AsyncEvent;
import jakarta.servlet.AsyncListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.hibernate.Session;
import org.hibernate.query.Query;

import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.OrderEventBroker;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;

@WebServlet(urlPatterns = "/api/stream", asyncSupported = true)
public class GlobalSSEServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(GlobalSSEServlet.class);

    private static final long serialVersionUID = 1L;

    private static final Set<PrintWriter> activeWriters = ConcurrentHashMap.newKeySet();
    private static final ScheduledExecutorService heartbeatScheduler = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "SSE-Heartbeat");
        thread.setDaemon(true);
        return thread;
    });

    static {
        heartbeatScheduler.scheduleAtFixedRate(() -> {
            for (PrintWriter writer : activeWriters) {
                try {
                    synchronized (writer) {
                        writer.write(":\n\n");
                        writer.flush();
                    }
                } catch (Exception e) {
                    activeWriters.remove(writer);
                }
            }
        }, 15, 15, TimeUnit.SECONDS);
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {

        response.setContentType("text/event-stream");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("Connection", "keep-alive");

        User user = AuthorizationUtils.requireAuthenticated(request);
        final User finalUser = user;

        String topicParam = request.getParameter("topic");
        if (topicParam == null || topicParam.trim().isEmpty()) {
            response.sendError(HttpServletResponse.SC_BAD_REQUEST, "Missing topic");
            return;
        }

        final List<String> topicsToSubscribe = new ArrayList<>();

        if ("rider_orders".equalsIgnoreCase(topicParam)) {
            if (user == null || (!"delivery_partner".equals(user.getRole()) && !"super_admin".equals(user.getRole()))) {
                response.sendError(HttpServletResponse.SC_FORBIDDEN, "Forbidden");
                return;
            }
            topicsToSubscribe.add("topic:rider_orders");
            topicsToSubscribe.add("topic:rider_orders:" + user.getUserID());
        } else if ("restaurant_orders".equalsIgnoreCase(topicParam)) {
            if (user == null || (!"restaurant_admin".equals(user.getRole()) && !"super_admin".equals(user.getRole()))) {
                response.sendError(HttpServletResponse.SC_FORBIDDEN, "Forbidden");
                return;
            }
            String restIdParam = request.getParameter("restaurantId");
            int restId = 0;
            if (restIdParam != null && !restIdParam.trim().isEmpty()) {
                try { restId = Integer.parseInt(restIdParam); } catch (Exception e) {}
            }
            int adminRestId = getRestaurantIdForAdmin(user.getUserID());
            if ("restaurant_admin".equals(user.getRole())) {
                if (restId > 0 && restId != adminRestId) {
                    response.sendError(HttpServletResponse.SC_FORBIDDEN, "Forbidden: Unauthorized restaurant subscription");
                    return;
                }
                restId = adminRestId;
            }
            if (restId > 0) {
                topicsToSubscribe.add("topic:restaurant_orders:" + restId);
            }
            topicsToSubscribe.add("topic:new_orders");
        } else if ("admin_requests".equalsIgnoreCase(topicParam)) {
            if (user != null && "super_admin".equals(user.getRole())) {
                topicsToSubscribe.add("topic:admin_requests");
                topicsToSubscribe.add("topic:all_orders");
            } else {
                response.sendError(HttpServletResponse.SC_FORBIDDEN, "Forbidden");
                return;
            }
        } else if ("user_orders".equalsIgnoreCase(topicParam)) {
            if (!addAuthenticatedTopic("topic:user_orders", user, response, topicsToSubscribe)) {
                return;
            }
        } else if ("mailbox".equalsIgnoreCase(topicParam)) {
            if (!addAuthenticatedTopic("topic:mailbox", user, response, topicsToSubscribe)) {
                return;
            }
            if ("super_admin".equals(user.getRole())) {
                topicsToSubscribe.add("topic:mailbox:all");
            }
        } else if ("menu".equalsIgnoreCase(topicParam)) {
            String restIdParam = request.getParameter("restaurantId");
            if (restIdParam != null && !restIdParam.trim().isEmpty()) {
                topicsToSubscribe.add("topic:menu:" + restIdParam.trim());
            }
        } else if ("vrp".equalsIgnoreCase(topicParam)) {
            if (user != null && "super_admin".equals(user.getRole())) {
                topicsToSubscribe.add("topic:vrp");
            } else {
                response.sendError(HttpServletResponse.SC_FORBIDDEN, "Forbidden");
                return;
            }
        } else {
            response.sendError(HttpServletResponse.SC_BAD_REQUEST, "Invalid topic name");
            return;
        }

        final AsyncContext asyncContext = request.startAsync();
        asyncContext.setTimeout(0); // Infinite timeout

        final PrintWriter writer = response.getWriter();
        activeWriters.add(writer);

        // Log connection
        String userRole = user != null ? user.getRole() : "anonymous";
        int userId = user != null ? user.getUserID() : 0;
        LOGGER.info("[GlobalSSEServlet] Client connected to topic '" + topicParam + "' (User ID: " + userId + ", Role: " + userRole + ")");

        // Send initial connection packet
        synchronized (writer) {
            writer.write("event: connected\ndata: {}\n\n");
            writer.flush();
        }

        final OrderEventBroker.SSEListener listener = new OrderEventBroker.SSEListener() {
            @Override
            public void onUpdate(String data) {
                synchronized (writer) {
                    writer.write("data: " + data + "\n\n");
                    writer.flush();
                }
            }
        };

        // Register to all resolved topics
        for (String topic : topicsToSubscribe) {
            OrderEventBroker.getInstance().addTopicListener(topic, listener);
        }

        asyncContext.addListener(new AsyncListener() {
            private void cleanUp() {
                activeWriters.remove(writer);
                int uId = finalUser != null ? finalUser.getUserID() : 0;
                LOGGER.info("[GlobalSSEServlet] Client disconnected from topics " + topicsToSubscribe + " (User ID: " + uId + ")");
                for (String topic : topicsToSubscribe) {
                    OrderEventBroker.getInstance().removeTopicListener(topic, listener);
                }
            }

            @Override
            public void onComplete(AsyncEvent event) throws IOException {
                cleanUp();
            }

            @Override
            public void onTimeout(AsyncEvent event) throws IOException {
                cleanUp();
                asyncContext.complete();
            }

            @Override
            public void onError(AsyncEvent event) throws IOException {
                cleanUp();
                asyncContext.complete();
            }

            @Override
            public void onStartAsync(AsyncEvent event) throws IOException {
            }
        });
    }

    private boolean addAuthenticatedTopic(String topicPrefix, User user, HttpServletResponse response, List<String> topicsToSubscribe)
            throws IOException {
        if (user == null) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Unauthorized");
            return false;
        }
        topicsToSubscribe.add(topicPrefix + ":" + user.getUserID());
        return true;
    }

    private int getRestaurantIdForAdmin(int adminUserId) {
        try (Session hibernateSession = DBUtils.openSession()) {
            String rHql = "from Restaurant where adminId = :adminId";
            Query<Restaurant> rQuery = hibernateSession.createQuery(rHql, Restaurant.class);
            rQuery.setParameter("adminId", adminUserId);
            Restaurant restaurant = rQuery.uniqueResult();
            if (restaurant != null) {
                return restaurant.getRestaurantId();
            }
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
        }
        return 0;
    }

    @Override
    public void destroy() {
        try {
            heartbeatScheduler.shutdown();
        } catch (Exception e) {}
        super.destroy();
    }
}
