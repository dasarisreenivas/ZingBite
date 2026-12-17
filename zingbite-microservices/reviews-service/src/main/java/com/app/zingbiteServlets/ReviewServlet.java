package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.util.List;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.hibernate.Session;
import com.app.zingbitedao.ReviewDAO;
import com.app.zingbitedaoimpl.ReviewDAOImplementation;
import com.app.zingbitemodels.Review;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/reviews")
public class ReviewServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(ReviewServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");

        String restIdStr = request.getParameter("restaurantId");
        if (restIdStr == null || restIdStr.trim().isEmpty()) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            response.getWriter().write("{\"error\":\"Missing restaurantId parameter\"}");
            return;
        }

        int restaurantId;
        try {
            restaurantId = Integer.parseInt(restIdStr.trim());
        } catch (NumberFormatException e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            response.getWriter().write("{\"error\":\"Invalid restaurantId parameter\"}");
            return;
        }
        if (restaurantId <= 0) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            response.getWriter().write("{\"error\":\"Invalid restaurantId parameter\"}");
            return;
        }

        try {
            ReviewDAO reviewDAO = new ReviewDAOImplementation();
            List<Review> reviews = reviewDAO.getReviewsByRestaurant(restaurantId);

            // Construct rich reviews JSON array with user names
            JsonArray reviewsArray = new JsonArray();
            try (Session session = DBUtils.openSession()) {
                Set<Integer> userIds = new HashSet<>();
                for (Review review : reviews) {
                    userIds.add(review.getUserId());
                }
                Map<Integer, User> usersById = new HashMap<>();
                if (!userIds.isEmpty()) {
                    List<User> users = session.createQuery("from User where userID in :userIds", User.class)
                        .setParameter("userIds", userIds)
                        .list();
                    for (User user : users) {
                        usersById.put(user.getUserID(), user);
                    }
                }
                for (Review r : reviews) {
                    reviewsArray.add(toReviewJson(r, usersById.get(r.getUserId())));
                }
            }

            response.getWriter().write(reviewsArray.toString());
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            response.getWriter().write("{\"error\":\"An error occurred while fetching reviews\"}");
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
            response.getWriter().write("{\"error\":\"Please log in to submit a review\"}");
            return;
        }

        JsonObject jsonResponse = new JsonObject();
        try {
            BufferedReader reader = request.getReader();
            JsonElement parsed = JsonParser.parseReader(reader);
            if (parsed == null || !parsed.isJsonObject()) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                response.getWriter().write("{\"error\":\"Invalid JSON request body\"}");
                return;
            }
            JsonObject requestBody = parsed.getAsJsonObject();

            if (!requestBody.has("restaurantId") || requestBody.get("restaurantId").isJsonNull()
                    || !requestBody.has("rating") || requestBody.get("rating").isJsonNull()
                    || !requestBody.has("reviewText") || requestBody.get("reviewText").isJsonNull()) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                response.getWriter().write("{\"error\":\"Missing required fields: restaurantId, rating, or reviewText\"}");
                return;
            }

            int restaurantId = requestBody.get("restaurantId").getAsInt();
            int rating = requestBody.get("rating").getAsInt();
            String reviewText = requestBody.get("reviewText").getAsString().trim();

            if (restaurantId <= 0) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                response.getWriter().write("{\"error\":\"Invalid restaurantId\"}");
                return;
            }

            if (rating < 1 || rating > 5) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                response.getWriter().write("{\"error\":\"Rating must be between 1 and 5\"}");
                return;
            }

            if (reviewText.isEmpty() || reviewText.length() > 1000) {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                response.getWriter().write("{\"error\":\"Review text must be between 1 and 1000 characters\"}");
                return;
            }

            ReviewDAO reviewDAO = new ReviewDAOImplementation();

            // Validate that the user has a completed order from this restaurant
            boolean hasOrdered = reviewDAO.hasCompletedOrder(user.getUserID(), restaurantId);
            if (!hasOrdered) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.getWriter().write("{\"error\":\"You can only review restaurants from which you have completed orders\"}");
                return;
            }

            Review review = new Review(user.getUserID(), restaurantId, rating, reviewText);
            boolean added = reviewDAO.addReview(review);

            if (added) {
                jsonResponse.addProperty("success", true);
                jsonResponse.addProperty("message", "Review added successfully");
            } else {
                response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                jsonResponse.addProperty("error", "Failed to save review");
            }
            response.getWriter().write(jsonResponse.toString());
        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException | NumberFormatException e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            jsonResponse.addProperty("error", "Invalid review payload");
            response.getWriter().write(jsonResponse.toString());
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            jsonResponse.addProperty("error", "An error occurred while saving the review");
            response.getWriter().write(jsonResponse.toString());
        }
    }

    static JsonObject toReviewJson(Review review, User user) {
        JsonObject obj = new JsonObject();
        obj.addProperty("id", review.getId());
        obj.addProperty("userId", review.getUserId());
        obj.addProperty("rating", review.getRating());
        obj.addProperty("reviewText", review.getReviewText());
        if (review.getCreatedAt() != null) {
            obj.addProperty("createdAt", review.getCreatedAt().toString());
        }
        if (review.getRestaurantReply() != null) {
            obj.addProperty("restaurantReply", review.getRestaurantReply());
        }
        if (review.getRestaurantReplyAt() != null) {
            obj.addProperty("restaurantReplyAt", review.getRestaurantReplyAt().toString());
        }
        obj.addProperty("userName", user != null ? user.getUserName() : "Anonymous");
        return obj;
    }
}
