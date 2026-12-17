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

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.StockRequest;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;

class RestaurantServiceFixesTest {
    @BeforeAll
    static void enableTestDb() {
        System.setProperty("zingbite.test", "true");
    }

    @Test
    void sduiRejectsPathTraversalAndServesValidPage() throws Exception {
        SduiServlet servlet = new SduiServlet();

        MockHttpServletRequest badReq = new MockHttpServletRequest("GET", "/api/sdui/../application");
        badReq.setPathInfo("/../application");
        MockHttpServletResponse badResp = new MockHttpServletResponse();
        servlet.doGet(badReq, badResp);
        assertEquals(400, badResp.getStatus());

        MockHttpServletRequest okReq = new MockHttpServletRequest("GET", "/api/sdui/homepage");
        okReq.setPathInfo("/homepage");
        MockHttpServletResponse okResp = new MockHttpServletResponse();
        servlet.doGet(okReq, okResp);
        assertEquals(200, okResp.getStatus());
    }

    @Test
    void homeIgnoresNonFiniteCoordinatesAndMenuRejectsInvalidRestaurantId() throws Exception {
        MockHttpServletRequest homeReq = new MockHttpServletRequest("GET", "/api/home");
        homeReq.setParameter("lat", "NaN");
        homeReq.setParameter("lng", "Infinity");
        MockHttpServletResponse homeResp = new MockHttpServletResponse();
        new HomeServlet().doGet(homeReq, homeResp);
        assertEquals(200, homeResp.getStatus());

        MockHttpServletRequest menuReq = new MockHttpServletRequest("GET", "/api/menu");
        menuReq.setParameter("restaurantId", "abc");
        MockHttpServletResponse menuResp = new MockHttpServletResponse();
        new MenuServlet().doGet(menuReq, menuResp);
        assertEquals(400, menuResp.getStatus());
    }

    @Test
    void stockRequestCannotBeApprovedTwiceAndEditMenuValidatesPrice() throws Exception {
        User admin;
        User customer;
        Restaurant restaurant;
        Menu menu;
        StockRequest stockReq;
        try (Session db = DBUtils.openSession()) {
            Transaction tx = db.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            admin = new User("RestAdmin", "ra_" + suffix + "@example.com", "hash", 9876543210L, "10 Test Rd");
            admin.setRole("restaurant_admin");
            customer = new User("Cust", "cu_" + suffix + "@example.com", "hash", 9876543211L, "11 Test Rd");
            customer.setRole("customer");
            db.persist(admin);
            db.persist(customer);
            db.flush();

            restaurant = new Restaurant("Biryani House", "30 mins", "Biryani", "10 Rd", 4.5f, true, admin.getUserID(), "images/biryani1.jpg");
            db.persist(restaurant);
            db.flush();

            menu = new Menu(restaurant, "Chicken Biryani", 250.0, "Spicy", true, "images/biryani1.jpg", 2, 1);
            db.persist(menu);
            db.flush();

            stockReq = new StockRequest(customer.getUserID(), "Cust", restaurant.getRestaurantId(), menu.getMenuId(), "Chicken Biryani", 5, 2, 3);
            db.persist(stockReq);
            tx.commit();
        }

        MockHttpSession adminSession = new MockHttpSession();
        adminSession.setAttribute("loggedInUser", admin);

        StockRequestServlet stockServlet = new StockRequestServlet();
        MockHttpServletRequest approveReq1 = new MockHttpServletRequest("POST", "/api/stock-requests");
        approveReq1.setSession(adminSession);
        approveReq1.setContentType("application/json");
        approveReq1.setContent(("{\"action\":\"approve\",\"requestId\":" + stockReq.getId() + "}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse approveResp1 = new MockHttpServletResponse();
        stockServlet.doPost(approveReq1, approveResp1);
        assertEquals(200, approveResp1.getStatus());

        MockHttpServletRequest approveReq2 = new MockHttpServletRequest("POST", "/api/stock-requests");
        approveReq2.setSession(adminSession);
        approveReq2.setContentType("application/json");
        approveReq2.setContent(("{\"action\":\"reject\",\"requestId\":" + stockReq.getId() + "}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse approveResp2 = new MockHttpServletResponse();
        stockServlet.doPost(approveReq2, approveResp2);
        assertEquals(409, approveResp2.getStatus());

        MockHttpServletRequest badEditReq = new MockHttpServletRequest("POST", "/api/restaurant-admin");
        badEditReq.setSession(adminSession);
        badEditReq.setContentType("application/json");
        badEditReq.setContent(("{\"action\":\"editMenuItem\",\"menuId\":" + menu.getMenuId() + ",\"name\":\"Test\",\"price\":-10}").getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse badEditResp = new MockHttpServletResponse();
        new RestaurantAdminServlet().doPost(badEditReq, badEditResp);
        assertEquals(400, badEditResp.getStatus());
    }
}
