package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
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

    @Test
    void invalidRoomIdQueryReturnsBadRequest() throws Exception {
        User host = seedUser();
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("loggedInUser", host);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        request.setPathInfo("/details");
        request.setParameter("roomId", "abc");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new GroupOrderServlet().doGet(request, response);

        assertEquals(400, response.getStatus());
    }

    @Test
    void checkoutRejectsDoubleCheckoutWithoutReopeningFrozenRoom() throws Exception {
        User host = seedUser();
        int menuId;
        int restaurantId;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            Restaurant restaurant = new Restaurant("Group Rest " + suffix, "25 mins", "Indian", "Street 2", 4.4f, true, 1, "r.png");
            restaurant.setOpen(true);
            restaurant.setActive(true);
            db.persist(restaurant);
            Menu menu = new Menu(restaurant, "Idli " + suffix, 60.0, "Steamed", true, "idli.png", 10);
            db.persist(menu);
            tx.commit();
            menuId = menu.getMenuId();
            restaurantId = restaurant.getRestaurantId();
        }

        GroupRoom room = GroupOrderManager.createRoom(restaurantId, host.getUserID());
        try {
            GroupOrderManager.update(room.roomId, current ->
                    current.userCarts.computeIfAbsent(host.getUserID(), ignored -> new java.util.HashMap<>()).put(menuId, 2));

            MockHttpSession session = new MockHttpSession();
            session.setAttribute("loggedInUser", host);

            MockHttpServletRequest firstReq = new MockHttpServletRequest();
            firstReq.setSession(session);
            firstReq.setPathInfo("/checkout");
            firstReq.setContentType("application/json");
            firstReq.setContent(("{\"roomId\":" + room.roomId + "}").getBytes(StandardCharsets.UTF_8));
            MockHttpServletResponse firstResp = new MockHttpServletResponse();
            new GroupOrderServlet().doPost(firstReq, firstResp);
            assertEquals(200, firstResp.getStatus());

            MockHttpServletRequest secondReq = new MockHttpServletRequest();
            secondReq.setSession(session);
            secondReq.setPathInfo("/checkout");
            secondReq.setContentType("application/json");
            secondReq.setContent(("{\"roomId\":" + room.roomId + "}").getBytes(StandardCharsets.UTF_8));
            MockHttpServletResponse secondResp = new MockHttpServletResponse();
            new GroupOrderServlet().doPost(secondReq, secondResp);
            assertEquals(409, secondResp.getStatus());

            assertFalse(GroupOrderManager.getRoomById(room.roomId).isActive);
        } finally {
            GroupOrderManager.removeRoom(room.roomId);
        }
    }

    private User seedUser() {
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            User user = new User("Host " + suffix, "group_" + suffix + "@example.com", "hash", 9876543210L, "10 Road");
            db.persist(user);
            tx.commit();
            return user;
        }
    }
}
