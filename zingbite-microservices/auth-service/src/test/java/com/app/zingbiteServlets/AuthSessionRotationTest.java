package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.PasswordUtils;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

class AuthSessionRotationTest {

    @BeforeAll
    static void enableTestMode() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void loginRotatesExistingSessionId() throws Exception {
        String email = "rotate_login_" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        String rawPass = "StrongPass@1";
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            User user = new User("Login User", email, PasswordUtils.hashPassword(rawPass), 9876543210L, "12 Main St");
            session.persist(user);
            tx.commit();
        }

        MockHttpSession preAuthSession = new MockHttpSession();
        String initialSessionId = preAuthSession.getId();

        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setSession(preAuthSession);
        req.setContentType("application/json");
        JsonObject body = new JsonObject();
        body.addProperty("email", email);
        body.addProperty("password", rawPass);
        req.setContent(body.toString().getBytes(StandardCharsets.UTF_8));

        MockHttpServletResponse resp = new MockHttpServletResponse();
        new LoginServlet().doPost(req, resp);

        assertEquals(200, resp.getStatus());
        JsonObject respJson = JsonParser.parseString(resp.getContentAsString()).getAsJsonObject();
        assertTrue(respJson.get("success").getAsBoolean());
        assertNotEquals(initialSessionId, req.getSession(false).getId());
    }

    @Test
    void registerRotatesExistingSessionId() throws Exception {
        String email = "rotate_reg_" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        MockHttpSession preRegSession = new MockHttpSession();
        String initialSessionId = preRegSession.getId();

        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setSession(preRegSession);
        req.setContentType("application/json");
        JsonObject body = new JsonObject();
        body.addProperty("username", "New User");
        body.addProperty("email", email);
        body.addProperty("password", "StrongPass@1");
        body.addProperty("confirmPassword", "StrongPass@1");
        body.addProperty("mobile", "9876543211");
        body.addProperty("address", "24 Park Ave");
        req.setContent(body.toString().getBytes(StandardCharsets.UTF_8));

        MockHttpServletResponse resp = new MockHttpServletResponse();
        new RegisterServlet().doPost(req, resp);

        assertEquals(200, resp.getStatus());
        JsonObject respJson = JsonParser.parseString(resp.getContentAsString()).getAsJsonObject();
        assertTrue(respJson.get("success").getAsBoolean());
        assertNotEquals(initialSessionId, req.getSession(false).getId());
    }
}
