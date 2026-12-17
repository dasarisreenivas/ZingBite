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

class WishlistServletValidationTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void rejectsNullFoodItemIdWithBadRequest() throws Exception {
        User user;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            user = new User("WishUser", "wu_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            user.setRole("customer");
            db.persist(user);
            tx.commit();
        }

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/wishlist");
        req.setSession(session);
        req.setContentType("application/json");
        req.setContent("{\"foodItemId\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse resp = new MockHttpServletResponse();

        new WishlistServlet().doPost(req, resp);
        assertEquals(400, resp.getStatus());
    }
}
