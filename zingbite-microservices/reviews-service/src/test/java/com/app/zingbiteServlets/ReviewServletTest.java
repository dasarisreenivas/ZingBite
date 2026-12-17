package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.Review;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.JsonObject;

class ReviewServletTest {
    @Test
    void reviewJsonUsesBulkLoadedUserName() {
        Review review = new Review(7, 12, 5, "Great food");
        review.setId(3);
        review.setCreatedAt(new Date(0));

        User user = new User();
        user.setUserName("Asha Rao");

        JsonObject json = ReviewServlet.toReviewJson(review, user);

        assertEquals("Asha Rao", json.get("userName").getAsString());
        assertEquals("Great food", json.get("reviewText").getAsString());
    }

    @Test
    void handlesNullCreatedAtAndRejectsInvalidPostPayload() throws Exception {
        System.setProperty("zingbite.test", "true");
        Review review = new Review(7, 12, 5, "Great food");
        review.setCreatedAt(null);
        JsonObject json = ReviewServlet.toReviewJson(review, null);
        assertFalse(json.has("createdAt"));

        User user;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            user = new User("RevUser", "ru_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            user.setRole("customer");
            db.persist(user);
            tx.commit();
        }

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/reviews");
        req.setSession(session);
        req.setContentType("application/json");
        req.setContent("{\"restaurantId\":null,\"rating\":5,\"reviewText\":\"Nice\"}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new ReviewServlet().doPost(req, resp);
        assertEquals(400, resp.getStatus());
    }
}
