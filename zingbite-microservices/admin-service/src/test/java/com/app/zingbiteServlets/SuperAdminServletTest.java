package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitemodels.RestaurantRequest;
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

class SuperAdminServletTest {

    @BeforeAll
    static void enableTestMode() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void nonSuperAdminGets403OnGetAndPost() throws Exception {
        User customer = persistUser("customer");
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", customer);

        MockHttpServletRequest getReq = new MockHttpServletRequest("GET", "/api/super-admin");
        getReq.setSession(session);
        MockHttpServletResponse getResp = new MockHttpServletResponse();
        new SuperAdminServlet().doGet(getReq, getResp);
        assertEquals(403, getResp.getStatus());

        MockHttpServletRequest postReq = new MockHttpServletRequest("POST", "/api/super-admin");
        postReq.setSession(session);
        postReq.setContent("{\"action\":\"toggleBlockUser\",\"userId\":1}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse postResp = new MockHttpServletResponse();
        new SuperAdminServlet().doPost(postReq, postResp);
        assertEquals(403, postResp.getStatus());
    }

    @Test
    void validationGuardsInvalidPayloadsRolesRiderStatusAndSelfBlock() throws Exception {
        User admin = persistUser("super_admin");
        User otherUser = persistUser("customer");
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", admin);
        SuperAdminServlet servlet = new SuperAdminServlet();

        // Malformed JSON -> 400
        assertEquals(400, post(servlet, session, "{bad").getStatus());

        // Invalid role -> 400
        JsonObject badRole = new JsonObject();
        badRole.addProperty("action", "changeUserRole");
        badRole.addProperty("userId", otherUser.getUserID());
        badRole.addProperty("role", "root_god");
        assertEquals(400, post(servlet, session, badRole.toString()).getStatus());

        // Invalid riderStatus -> 400
        JsonObject badRider = new JsonObject();
        badRider.addProperty("action", "changeRiderStatus");
        badRider.addProperty("userId", otherUser.getUserID());
        badRider.addProperty("riderStatus", "Offline");
        assertEquals(400, post(servlet, session, badRider.toString()).getStatus());

        // Self-block -> 400
        JsonObject selfBlock = new JsonObject();
        selfBlock.addProperty("action", "toggleBlockUser");
        selfBlock.addProperty("userId", admin.getUserID());
        assertEquals(400, post(servlet, session, selfBlock.toString()).getStatus());

        // Blocking another user succeeds -> 200
        JsonObject blockOther = new JsonObject();
        blockOther.addProperty("action", "toggleBlockUser");
        blockOther.addProperty("userId", otherUser.getUserID());
        MockHttpServletResponse blockResp = post(servlet, session, blockOther.toString());
        assertEquals(200, blockResp.getStatus());
        JsonObject blockJson = JsonParser.parseString(blockResp.getContentAsString()).getAsJsonObject();
        assertTrue(blockJson.get("blocked").getAsBoolean());
    }

    @Test
    void reviewRestaurantRejectsInvalidStatusAndDuplicateApproval() throws Exception {
        User admin = persistUser("super_admin");
        User owner = persistUser("customer");
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", admin);
        SuperAdminServlet servlet = new SuperAdminServlet();

        RestaurantRequest approvedReq = new RestaurantRequest(
                "Existing Bistro", "Italian", "", "25 mins",
                "https://example.com/img.jpg", "LIC1234567890", "AAD123456789", "GST123",
                owner.getUserID(), "2026-12-06");
        approvedReq.setStatus("Approved");
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            db.persist(approvedReq);
            tx.commit();
        }

        // Invalid status -> 400
        JsonObject invalidStatus = new JsonObject();
        invalidStatus.addProperty("action", "reviewRestaurant");
        invalidStatus.addProperty("requestId", approvedReq.getId());
        invalidStatus.addProperty("status", "Pending");
        assertEquals(400, post(servlet, session, invalidStatus.toString()).getStatus());

        // Re-approving an already Approved request -> 409 Conflict
        JsonObject reApprove = new JsonObject();
        reApprove.addProperty("action", "reviewRestaurant");
        reApprove.addProperty("requestId", approvedReq.getId());
        reApprove.addProperty("status", "Approved");
        assertEquals(409, post(servlet, session, reApprove.toString()).getStatus());
    }

    private static MockHttpServletResponse post(SuperAdminServlet servlet, MockHttpSession session, String json)
            throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/super-admin");
        req.setSession(session);
        req.setContent(json.getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();
        servlet.doPost(req, resp);
        return resp;
    }

    private static User persistUser(String role) {
        String email = role + "_" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        User user = new User("User " + role, email, PasswordUtils.hashPassword("StrongPass@1"), 9876543210L, "10 Main St");
        user.setRole(role);
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            session.persist(user);
            tx.commit();
        }
        return user;
    }
}
