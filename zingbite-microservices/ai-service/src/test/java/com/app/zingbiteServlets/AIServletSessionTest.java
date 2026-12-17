package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

class AIServletSessionTest {

    @Test
    void agentChatOverridesClientSessionIdAndIdentityFromHttpSession() throws Exception {
        System.setProperty("zingbite.test", "true");
        User persistedUser;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            persistedUser = new User("AI Tester", "ai_" + suffix + "@example.com", "hash", 9876543210L, "10 Test Rd");
            persistedUser.setRole("customer");
            db.persist(persistedUser);
            tx.commit();
        }

        AtomicReference<JsonObject> capturedPayload = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/agent/chat", exchange -> {
            byte[] bodyBytes = exchange.getRequestBody().readAllBytes();
            capturedPayload.set(JsonParser.parseString(new String(bodyBytes, StandardCharsets.UTF_8)).getAsJsonObject());
            byte[] ok = "{\"status\":\"success\",\"message\":\"Hi\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, ok.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(ok);
            }
        });
        server.start();

        String prevProp = System.getProperty("ZINGBITE_AGENT_SERVICE_URL");
        try {
            System.setProperty("ZINGBITE_AGENT_SERVICE_URL", "http://127.0.0.1:" + server.getAddress().getPort());
            AIServlet servlet = new AIServlet();

            MockHttpSession guestSession = new MockHttpSession();
            MockHttpServletRequest guestReq = new MockHttpServletRequest("POST", "/api/ai/agent/chat");
            guestReq.setPathInfo("/agent/chat");
            guestReq.setSession(guestSession);
            guestReq.setContentType("application/json");
            guestReq.setContent("{\"message\":\"hello\",\"sessionId\":\"session_victim\",\"context\":{\"userId\":999,\"role\":\"super_admin\"}}".getBytes(StandardCharsets.UTF_8));

            MockHttpServletResponse guestResp = new MockHttpServletResponse();
            servlet.doPost(guestReq, guestResp);

            JsonObject forwardedGuest = capturedPayload.get();
            assertEquals(guestSession.getId() + ":guest", forwardedGuest.get("sessionId").getAsString());
            assertFalse(forwardedGuest.getAsJsonObject("context").has("userId"));
            assertEquals("customer", forwardedGuest.getAsJsonObject("context").get("role").getAsString());

            MockHttpSession authSession = new MockHttpSession();
            authSession.setAttribute("loggedInUser", persistedUser);

            MockHttpServletRequest authReq = new MockHttpServletRequest("POST", "/api/ai/agent/chat");
            authReq.setPathInfo("/agent/chat");
            authReq.setSession(authSession);
            authReq.setContentType("application/json");
            authReq.setContent("{\"message\":\"hello\",\"sessionId\":\"session_guest\",\"context\":{\"userId\":1,\"role\":\"super_admin\"}}".getBytes(StandardCharsets.UTF_8));

            MockHttpServletResponse authResp = new MockHttpServletResponse();
            servlet.doPost(authReq, authResp);

            JsonObject forwardedAuth = capturedPayload.get();
            assertEquals(authSession.getId() + ":" + persistedUser.getUserID(), forwardedAuth.get("sessionId").getAsString());
            assertEquals(persistedUser.getUserID(), forwardedAuth.getAsJsonObject("context").get("userId").getAsInt());
            assertEquals("customer", forwardedAuth.getAsJsonObject("context").get("role").getAsString());
        } finally {
            server.stop(0);
            if (prevProp == null) {
                System.clearProperty("ZINGBITE_AGENT_SERVICE_URL");
            } else {
                System.setProperty("ZINGBITE_AGENT_SERVICE_URL", prevProp);
            }
        }
    }
}
