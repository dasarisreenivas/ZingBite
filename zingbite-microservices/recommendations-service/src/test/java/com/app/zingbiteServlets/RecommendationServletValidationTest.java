package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RecommendationServletValidationTest {
    @Test
    void rejectsNonPositiveRestaurantId() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/recommendations");
        req.setParameter("restaurantId", "0");
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new RecommendationServlet().doGet(req, resp);
        assertEquals(400, resp.getStatus());
    }
}
