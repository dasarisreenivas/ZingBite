package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.PasswordUtils;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

class AuthServletsValidationTest {

    @BeforeAll
    static void enableTestMode() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void loginRejectsMalformedAndNullPayloadsWith400() throws Exception {
        MockHttpServletRequest badJsonReq = new MockHttpServletRequest("POST", "/api/login");
        badJsonReq.setContent("{not-json".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse badJsonResp = new MockHttpServletResponse();
        new LoginServlet().doPost(badJsonReq, badJsonResp);
        assertEquals(400, badJsonResp.getStatus());

        MockHttpServletRequest nullFieldReq = new MockHttpServletRequest("POST", "/api/login");
        nullFieldReq.setContent("{\"email\":null,\"password\":\"secret\"}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse nullFieldResp = new MockHttpServletResponse();
        new LoginServlet().doPost(nullFieldReq, nullFieldResp);
        assertEquals(400, nullFieldResp.getStatus());
    }

    @Test
    void loginStatusRegeneratesExpiredCsrfToken() throws Exception {
        String email = "csrf_refresh_" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        User user = new User("Csrf User", email, PasswordUtils.hashPassword("StrongPass@1"), 9876543210L, "12 Main St");
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            session.persist(user);
            tx.commit();
        }

        MockHttpSession httpSession = new MockHttpSession();
        httpSession.setAttribute("loggedInUser", user);
        httpSession.setAttribute("csrfToken", "expired-token-123");
        httpSession.setAttribute("csrfTokenUserId", String.valueOf(user.getUserID()));
        httpSession.setAttribute("csrfTokenExpiry", Instant.now().toEpochMilli() - 60_000L);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/login");
        req.setSession(httpSession);
        MockHttpServletResponse resp = new MockHttpServletResponse();
        new LoginServlet().doGet(req, resp);

        assertEquals(200, resp.getStatus());
        JsonObject respJson = JsonParser.parseString(resp.getContentAsString()).getAsJsonObject();
        assertTrue(respJson.get("loggedIn").getAsBoolean());
        String newToken = respJson.get("csrfToken").getAsString();
        assertNotNull(newToken);
        assertNotEquals("expired-token-123", newToken);
    }

    @Test
    void registerValidatesPayloadEmailMobileAndCoordinatesWith400() throws Exception {
        LoginServletTestHelper helper = new LoginServletTestHelper();
        assertEquals(400, helper.postRegister("{bad-json").getStatus());

        JsonObject invalidEmail = baseRegisterPayload("not-an-email", "9876543210");
        assertEquals(400, helper.postRegister(invalidEmail.toString()).getStatus());

        JsonObject invalidMobile = baseRegisterPayload("valid@example.com", "123");
        assertEquals(400, helper.postRegister(invalidMobile.toString()).getStatus());

        JsonObject invalidCoords = baseRegisterPayload("valid2@example.com", "+919876543210");
        invalidCoords.addProperty("latitude", 120.0);
        invalidCoords.addProperty("longitude", 77.5);
        assertEquals(400, helper.postRegister(invalidCoords.toString()).getStatus());
    }

    @Test
    void profileUpdateRejectsInvalidMobileAndMalformedJsonWith400() throws Exception {
        String email = "profile_val_" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        User user = new User("Profile User", email, PasswordUtils.hashPassword("StrongPass@1"), 9876543210L, "12 Main St");
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            session.persist(user);
            tx.commit();
        }

        MockHttpSession httpSession = new MockHttpSession();
        httpSession.setAttribute("loggedInUser", user);

        MockHttpServletRequest badJsonReq = new MockHttpServletRequest("POST", "/api/profile");
        badJsonReq.setSession(httpSession);
        badJsonReq.setContent("{bad".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse badJsonResp = new MockHttpServletResponse();
        new ProfileServlet().doPost(badJsonReq, badJsonResp);
        assertEquals(400, badJsonResp.getStatus());

        MockHttpServletRequest badMobileReq = new MockHttpServletRequest("POST", "/api/profile");
        badMobileReq.setSession(httpSession);
        JsonObject updateBody = new JsonObject();
        updateBody.addProperty("action", "update");
        updateBody.addProperty("username", "Profile User");
        updateBody.addProperty("mobile", "abc");
        updateBody.addProperty("address", "12 Main St");
        badMobileReq.setContent(updateBody.toString().getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse badMobileResp = new MockHttpServletResponse();
        new ProfileServlet().doPost(badMobileReq, badMobileResp);
        assertEquals(400, badMobileResp.getStatus());
    }

    private static JsonObject baseRegisterPayload(String email, String mobile) {
        JsonObject body = new JsonObject();
        body.addProperty("username", "Test User");
        body.addProperty("email", email);
        body.addProperty("password", "StrongPass@1");
        body.addProperty("confirmPassword", "StrongPass@1");
        body.addProperty("mobile", mobile);
        body.addProperty("address", "42 Market Street");
        return body;
    }

    private static final class LoginServletTestHelper {
        MockHttpServletResponse postRegister(String payload) throws Exception {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/register");
            req.setContent(payload.getBytes(StandardCharsets.UTF_8));
            MockHttpServletResponse resp = new MockHttpServletResponse();
            new RegisterServlet().doPost(req, resp);
            return resp;
        }
    }
}
