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

class CareersAndContactValidationTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void careersRejectsBlockedUserAndInvalidAction() throws Exception {
        User blockedUser;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            blockedUser = new User("Blocked", "blk_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            blockedUser.setRole("customer");
            blockedUser.setBlocked(true);
            db.persist(blockedUser);
            tx.commit();
        }

        CareersServlet servlet = new CareersServlet();
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", blockedUser);

        MockHttpServletRequest appReq = new MockHttpServletRequest("GET", "/api/careers");
        appReq.setParameter("action", "applications");
        appReq.setSession(session);
        MockHttpServletResponse appResp = new MockHttpServletResponse();
        servlet.doGet(appReq, appResp);
        assertEquals(401, appResp.getStatus());

        MockHttpServletRequest badActionReq = new MockHttpServletRequest("GET", "/api/careers");
        badActionReq.setParameter("action", "unknown_action");
        MockHttpServletResponse badActionResp = new MockHttpServletResponse();
        servlet.doGet(badActionReq, badActionResp);
        assertEquals(400, badActionResp.getStatus());
    }

    @Test
    void contactRejectsInvalidEmailWithBadRequest() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/contact");
        req.setContentType("application/json");
        req.setContent("{\"name\":\"Asha\",\"email\":\"not-an-email\",\"subject\":\"Help\",\"message\":\"Hi\"}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new ContactServlet().doPost(req, resp);
        assertEquals(400, resp.getStatus());
    }
}
