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

class ChatServletValidationTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void chatRejectsNullMessageIdAndNullMessageTextWithBadRequest() throws Exception {
        User user;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            user = new User("ChatUser", "chat_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            user.setRole("customer");
            db.persist(user);
            tx.commit();
        }

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", user);
        ChatServlet servlet = new ChatServlet();

        MockHttpServletRequest postReq = new MockHttpServletRequest("POST", "/api/chat");
        postReq.setSession(session);
        postReq.setContentType("application/json");
        postReq.setContent("{\"messageText\":null,\"orderId\":1}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse postResp = new MockHttpServletResponse();
        servlet.doPost(postReq, postResp);
        assertEquals(400, postResp.getStatus());

        MockHttpServletRequest putReq = new MockHttpServletRequest("PUT", "/api/chat");
        putReq.setSession(session);
        putReq.setContentType("application/json");
        putReq.setContent("{\"messageId\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse putResp = new MockHttpServletResponse();
        servlet.doPut(putReq, putResp);
        assertEquals(400, putResp.getStatus());
    }
}
