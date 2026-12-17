package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

import com.app.zingbitemodels.Cart;
import com.app.zingbitemodels.CartItem;

class CartServletTest {

    @Test
    void removingLastItemClearsRestaurantContext() throws Exception {
        Cart cart = new Cart();
        cart.addItemToCart(new CartItem(10, 7, "Dosa", 80, 1, 0f));

        MockHttpSession session = new MockHttpSession();
        session.setAttribute("cart", cart);
        session.setAttribute("restaurantId", 7);
        session.setAttribute("restaurantName", "South Kitchen");

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        request.setContentType("application/json");
        request.setContent("{\"action\":\"remove\",\"itemId\":10}".getBytes());

        new CartServlet().doPost(request, new MockHttpServletResponse());

        assertNull(session.getAttribute("restaurantId"));
        assertNull(session.getAttribute("restaurantName"));
    }

    @Test
    void unknownActionReturnsBadRequest() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(new MockHttpSession());
        request.setContentType("application/json");
        request.setContent("{\"action\":\"unknownAction\"}".getBytes());
        MockHttpServletResponse response = new MockHttpServletResponse();

        new CartServlet().doPost(request, response);

        assertEquals(400, response.getStatus());
    }
}
