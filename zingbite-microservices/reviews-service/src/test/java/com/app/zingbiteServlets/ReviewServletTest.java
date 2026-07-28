package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Date;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.Review;
import com.app.zingbitemodels.User;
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
}
