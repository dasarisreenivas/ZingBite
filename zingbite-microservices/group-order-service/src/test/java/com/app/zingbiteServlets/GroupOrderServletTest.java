package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import com.app.zingbiteutils.GroupOrderManager;
import com.app.zingbiteutils.GroupOrderManager.GroupRoom;

class GroupOrderServletTest {

    @Test
    void roomDetailsRequireAuthenticatedParticipant() throws Exception {
        GroupRoom room = GroupOrderManager.createRoom(7, 11);
        try {
            MockHttpServletRequest request = new MockHttpServletRequest();
            request.setPathInfo("/details");
            request.setParameter("roomId", String.valueOf(room.roomId));
            MockHttpServletResponse response = new MockHttpServletResponse();

            new GroupOrderServlet().doGet(request, response);

            assertEquals(401, response.getStatus());
        } finally {
            GroupOrderManager.removeRoom(room.roomId);
        }
    }

    @Test
    void splitBillRequiresAuthenticatedParticipant() throws Exception {
        GroupRoom room = GroupOrderManager.createRoom(7, 11);
        try {
            MockHttpServletRequest request = new MockHttpServletRequest();
            request.setPathInfo("/bill");
            request.setParameter("roomId", String.valueOf(room.roomId));
            MockHttpServletResponse response = new MockHttpServletResponse();

            new GroupOrderServlet().doGet(request, response);

            assertEquals(401, response.getStatus());
        } finally {
            GroupOrderManager.removeRoom(room.roomId);
        }
    }
}
