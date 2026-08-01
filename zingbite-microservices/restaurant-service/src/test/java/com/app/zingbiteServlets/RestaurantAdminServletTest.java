package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Map;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.User;
import com.google.gson.JsonObject;

class RestaurantAdminServletTest {
    @Test
    void orderJsonUsesBulkLoadedUsers() {
        Orders order = new Orders();
        order.setOrderId(42);
        order.setOrderStatus(OrderStatus.PREPARING);
        order.setTotalAmount(250);
        order.setOrderTime("Today");
        order.setUserId(7);
        order.setRiderId(8);

        User customer = new User();
        customer.setUserID(7);
        customer.setUserName("Asha Rao");
        customer.setPhoneNumber(9876543210L);
        customer.setAddress("MG Road");
        User rider = new User();
        rider.setUserID(8);
        rider.setUserName("Kiran");

        JsonObject json = RestaurantAdminServlet.toOrderJson(order, Map.of(7, customer, 8, rider));

        assertEquals("Asha Rao", json.get("userName").getAsString());
        assertEquals("9876543210", json.get("userPhone").getAsString());
        assertEquals("Kiran", json.get("riderName").getAsString());
    }

    @Test
    void validatesPreparationTimeAtTheApiBoundary() {
        JsonObject valid = new JsonObject();
        valid.addProperty("preparationTime", 24);
        JsonObject invalid = new JsonObject();
        invalid.addProperty("preparationTime", 181);

        assertEquals(24, RestaurantAdminServlet.readPreparationTime(valid));
        assertThrows(IllegalArgumentException.class, () -> RestaurantAdminServlet.readPreparationTime(invalid));
    }
}
