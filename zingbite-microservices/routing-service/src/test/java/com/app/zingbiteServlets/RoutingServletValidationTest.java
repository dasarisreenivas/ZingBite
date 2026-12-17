package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.VRPRouteOptimizer;

class RoutingServletValidationTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void validatesOrderIdAndSyncsAStarFlag() throws Exception {
        User admin;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            admin = new User("SuperAdmin", "sa_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            admin.setRole("super_admin");
            db.persist(admin);
            tx.commit();
        }

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", admin);

        MockHttpServletRequest badRouteReq = new MockHttpServletRequest("GET", "/api/delivery/route");
        badRouteReq.setSession(session);
        badRouteReq.setParameter("orderId", "invalid");
        MockHttpServletResponse badRouteResp = new MockHttpServletResponse();
        new RouteServlet().doGet(badRouteReq, badRouteResp);
        assertEquals(400, badRouteResp.getStatus());

        VRPServlet vrpServlet = new VRPServlet();
        MockHttpServletRequest toggleReq = new MockHttpServletRequest("POST", "/api/delivery/vrp");
        toggleReq.setSession(session);
        toggleReq.setContentType("application/json");
        toggleReq.setContent("{\"action\":\"toggleAStar\",\"useAStar\":false}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse toggleResp = new MockHttpServletResponse();
        vrpServlet.doPost(toggleReq, toggleResp);
        assertEquals(200, toggleResp.getStatus());
        assertEquals(false, VRPRouteOptimizer.useAStar);

        MockHttpServletRequest resetReq = new MockHttpServletRequest("POST", "/api/delivery/vrp");
        resetReq.setSession(session);
        resetReq.setContentType("application/json");
        resetReq.setContent("{\"action\":\"reset\"}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resetResp = new MockHttpServletResponse();
        vrpServlet.doPost(resetReq, resetResp);
        assertEquals(200, resetResp.getStatus());
        assertEquals(true, VRPRouteOptimizer.useAStar);
    }
}
