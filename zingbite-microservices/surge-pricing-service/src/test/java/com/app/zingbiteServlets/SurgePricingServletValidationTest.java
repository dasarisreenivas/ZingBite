package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SurgePricingServletValidationTest {
    @Test
    void handlesNonFiniteCoordinatesSafely() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/surge");
        req.setParameter("latitude", "NaN");
        req.setParameter("longitude", "Infinity");
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new SurgePricingServlet().doGet(req, resp);
        assertEquals(200, resp.getStatus());
    }
}
