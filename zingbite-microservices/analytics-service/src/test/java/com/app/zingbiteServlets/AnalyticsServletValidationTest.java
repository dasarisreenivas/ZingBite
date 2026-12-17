package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class AnalyticsServletValidationTest {
    @Test
    void acceptsObjectEventDataAndRejectsBlankEventType() throws Exception {
        AnalyticsServlet servlet = new AnalyticsServlet();

        MockHttpServletRequest badReq = new MockHttpServletRequest("POST", "/api/analytics");
        badReq.setContentType("application/json");
        badReq.setContent("{\"eventType\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse badResp = new MockHttpServletResponse();
        servlet.doPost(badReq, badResp);
        assertEquals(400, badResp.getStatus());

        MockHttpServletRequest okReq = new MockHttpServletRequest("POST", "/api/analytics");
        okReq.setContentType("application/json");
        okReq.setContent("{\"eventType\":\"SEARCH\",\"eventData\":{\"query\":\"biryani\"}}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse okResp = new MockHttpServletResponse();
        servlet.doPost(okReq, okResp);
        assertEquals(200, okResp.getStatus());
    }
}
