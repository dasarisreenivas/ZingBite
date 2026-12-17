package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.ai.MlPredictionLogger;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.JsonObject;

class AIServletSecurityTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void inventoryForecastRequiresAuthorizedAdmin() throws Exception {
        AIServlet servlet = new AIServlet();

        MockHttpServletRequest unauthReq = new MockHttpServletRequest("GET", "/api/ai/inventory/forecast");
        unauthReq.setPathInfo("/inventory/forecast");
        unauthReq.setParameter("restaurantId", "1");
        MockHttpServletResponse unauthResp = new MockHttpServletResponse();

        servlet.doGet(unauthReq, unauthResp);
        assertEquals(403, unauthResp.getStatus());
    }

    @Test
    void chatAssistBlocksCrossUserOrderIdor() throws Exception {
        User owner;
        User other;
        Orders order;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            owner = new User("OrderOwner", "oo_" + suffix + "@example.com", "hash", 9876543210L, "10 Test Rd");
            owner.setRole("customer");
            other = new User("OtherUser", "ou_" + suffix + "@example.com", "hash", 9876543211L, "11 Test Rd");
            other.setRole("customer");
            db.persist(owner);
            db.persist(other);
            db.flush();

            Restaurant rest = new Restaurant("Test Resto", "30 mins", "Indian", "Addr", 4.5f, true, owner.getUserID(), "img.jpg");
            db.persist(rest);
            db.flush();

            order = new Orders(rest, owner.getUserID(), "Today", 100.0f, OrderStatus.PLACED, "UPI");
            db.persist(order);
            tx.commit();
        }

        MockHttpSession otherSession = new MockHttpSession();
        otherSession.setAttribute("loggedInUser", other);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/ai/chat-assist");
        req.setPathInfo("/chat-assist");
        req.setSession(otherSession);
        req.setContentType("application/json");
        req.setContent(("{\"messageText\":\"Where is my food?\",\"orderId\":" + order.getOrderId() + "}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new AIServlet().doPost(req, resp);
        assertEquals(403, resp.getStatus());
    }

    @Test
    void feedbackRejectsCrossUserPredictionLogMutation() throws Exception {
        User owner;
        User attacker;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            owner = new User("PredOwner", "po_" + suffix + "@example.com", "hash", 9876543214L, "14 Test Rd");
            owner.setRole("customer");
            attacker = new User("PredAttacker", "pa_" + suffix + "@example.com", "hash", 9876543215L, "15 Test Rd");
            attacker.setRole("customer");
            db.persist(owner);
            db.persist(attacker);
            tx.commit();
        }

        Long predId = new MlPredictionLogger().log("/eta", "eta", "v1", owner.getUserID(), new JsonObject(), new JsonObject());
        if (predId == null) {
            return;
        }

        MockHttpSession attackerSession = new MockHttpSession();
        attackerSession.setAttribute("loggedInUser", attacker);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/ai/feedback");
        req.setPathInfo("/feedback");
        req.setSession(attackerSession);
        req.setContentType("application/json");
        req.setContent(("{\"predictionId\":" + predId + ",\"outcome\":{\"rating\":1}}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new AIServlet().doPost(req, resp);
        assertEquals(403, resp.getStatus());
    }

    @Test
    void cartOptimizeRejectsNonArrayCartItemsWithBadRequest() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/ai/cart-optimize");
        req.setPathInfo("/cart-optimize");
        req.setContentType("application/json");
        req.setContent("{\"cartItems\":\"invalid\"}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new AIServlet().doPost(req, resp);
        assertEquals(400, resp.getStatus());
        assertTrue(resp.getContentAsString().contains("cartItems"));
    }
}
