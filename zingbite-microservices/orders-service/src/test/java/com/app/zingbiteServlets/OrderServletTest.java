package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;

class OrderServletTest {

    private User seedUser() {
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            User user = new User("User " + suffix, "order_test_" + suffix + "@example.com", "hash", 9876543210L, "1 Main St");
            session.persist(user);
            tx.commit();
            return user;
        }
    }

    @Test
    void invalidOrderIdQueryReturnsBadRequestInsteadOfOrderList() throws Exception {
        User user = seedUser();
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        request.setParameter("orderId", "not-a-number");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new OrderServlet().doGet(request, response);

        assertEquals(400, response.getStatus());
    }

    @Test
    void malformedJsonBodyReturnsBadRequest() throws Exception {
        User user = seedUser();
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        request.setContentType("application/json");
        request.setContent("{bad-json".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse response = new MockHttpServletResponse();

        new OrderServlet().doPost(request, response);

        assertEquals(400, response.getStatus());
    }
}
