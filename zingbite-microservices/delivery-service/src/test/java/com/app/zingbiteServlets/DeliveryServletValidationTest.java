package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;

class DeliveryServletValidationTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void rejectsNullOrderIdWithBadRequestAndCompletesDeliveredAtomically() throws Exception {
        User rider;
        User customer;
        Orders order;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            rider = new User("Rider", "rider_" + suffix + "@example.com", "hash", 9876543210L, "10 Rd");
            rider.setRole("delivery_partner");
            customer = new User("Cust", "cust_" + suffix + "@example.com", "hash", 9876543211L, "11 Rd");
            customer.setRole("customer");
            db.persist(rider);
            db.persist(customer);
            db.flush();

            Restaurant rest = new Restaurant("Test Rest", "30 mins", "Indian", "Addr", 4.5f, true, customer.getUserID(), "img.jpg");
            db.persist(rest);
            db.flush();

            order = new Orders(rest, customer.getUserID(), "Today", 120.0f, OrderStatus.OUT_FOR_DELIVERY, "UPI");
            order.setRiderId(rider.getUserID());
            order.setGpsCoordinates("12.97,77.59");
            db.persist(order);
            tx.commit();
        }

        MockHttpSession riderSession = new MockHttpSession();
        riderSession.setAttribute("loggedInUser", rider);

        MockHttpServletRequest nullReq = new MockHttpServletRequest("POST", "/api/delivery");
        nullReq.setSession(riderSession);
        nullReq.setContentType("application/json");
        nullReq.setContent("{\"action\":\"acceptOrder\",\"orderId\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse nullResp = new MockHttpServletResponse();
        new DeliveryServlet().doPost(nullReq, nullResp);
        assertEquals(400, nullResp.getStatus());

        MockHttpServletRequest locNullReq = new MockHttpServletRequest("POST", "/api/delivery/location");
        locNullReq.setSession(riderSession);
        locNullReq.setContentType("application/json");
        locNullReq.setContent("{\"orderId\":null,\"latitude\":12.9,\"longitude\":77.5}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse locNullResp = new MockHttpServletResponse();
        new RiderLocationServlet().doPost(locNullReq, locNullResp);
        assertEquals(400, locNullResp.getStatus());

        MockHttpServletRequest deliverReq = new MockHttpServletRequest("POST", "/api/delivery");
        deliverReq.setSession(riderSession);
        deliverReq.setContentType("application/json");
        deliverReq.setContent(("{\"orderId\":\"ZB-" + order.getOrderId() + "\",\"status\":\"delivered\"}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse deliverResp = new MockHttpServletResponse();
        new DeliveryServlet().doPost(deliverReq, deliverResp);
        assertEquals(200, deliverResp.getStatus());

        try (Session db = DBUtils.openSession()) {
            Orders updated = db.get(Orders.class, order.getOrderId());
            assertEquals(OrderStatus.DELIVERED, updated.getOrderStatus());
            assertEquals(100.0, updated.getGpsProgress());
            assertNull(updated.getGpsCoordinates());
        }
    }
}
