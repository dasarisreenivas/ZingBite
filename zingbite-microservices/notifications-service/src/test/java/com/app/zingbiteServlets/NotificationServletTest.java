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

import com.app.zingbitemodels.Notification;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;

class NotificationServletTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void preventsCrossUserMarkAsReadIdor() throws Exception {
        User owner;
        User attacker;
        Notification notification;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            owner = new User("Owner", "owner_" + suffix + "@example.com", "hash", 9876543210L, "10 Test Rd");
            owner.setRole("customer");
            attacker = new User("Attacker", "attacker_" + suffix + "@example.com", "hash", 9876543211L, "11 Test Rd");
            attacker.setRole("customer");
            db.persist(owner);
            db.persist(attacker);
            db.flush();

            notification = new Notification(owner.getUserID(), "Order #1", "Delivered");
            db.persist(notification);
            tx.commit();
        }

        NotificationServlet servlet = new NotificationServlet();

        MockHttpSession attackerSession = new MockHttpSession();
        attackerSession.setAttribute("loggedInUser", attacker);
        MockHttpServletRequest attackReq = new MockHttpServletRequest("POST", "/api/notifications");
        attackReq.setSession(attackerSession);
        attackReq.setContentType("application/json");
        attackReq.setContent(("{\"notificationId\":" + notification.getId() + "}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse attackResp = new MockHttpServletResponse();

        servlet.doPost(attackReq, attackResp);
        assertEquals(403, attackResp.getStatus());

        try (Session db = DBUtils.openSession()) {
            Notification reloaded = db.get(Notification.class, notification.getId());
            assertEquals("UNREAD", reloaded.getStatus());
        }

        MockHttpSession ownerSession = new MockHttpSession();
        ownerSession.setAttribute("loggedInUser", owner);
        MockHttpServletRequest ownerReq = new MockHttpServletRequest("POST", "/api/notifications");
        ownerReq.setSession(ownerSession);
        ownerReq.setContentType("application/json");
        ownerReq.setContent(("{\"notificationId\":" + notification.getId() + "}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse ownerResp = new MockHttpServletResponse();

        servlet.doPost(ownerReq, ownerResp);
        assertEquals(200, ownerResp.getStatus());

        try (Session db = DBUtils.openSession()) {
            Notification reloaded = db.get(Notification.class, notification.getId());
            assertEquals("READ", reloaded.getStatus());
        }
    }

    @Test
    void rejectsNullNotificationIdWithBadRequest() throws Exception {
        User user;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            user = new User("NotifyUser", "nu_" + suffix + "@example.com", "hash", 9876543212L, "12 Test Rd");
            user.setRole("customer");
            db.persist(user);
            tx.commit();
        }

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/notifications");
        req.setSession(session);
        req.setContentType("application/json");
        req.setContent("{\"notificationId\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new NotificationServlet().doPost(req, resp);
        assertEquals(400, resp.getStatus());
    }
}
