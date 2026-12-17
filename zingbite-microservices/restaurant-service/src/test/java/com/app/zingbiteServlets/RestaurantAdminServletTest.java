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
    void orderJsonIncludesItemsAndMenuDetails() {
        Orders order = new Orders();
        order.setOrderId(375);
        order.setOrderStatus(OrderStatus.DELIVERED);
        order.setTotalAmount(3221.60f);
        order.setOrderTime("August 23, 2026");
        order.setUserId(10);

        User customer = new User();
        customer.setUserID(10);
        customer.setUserName("chanti");
        customer.setPhoneNumber(919110772460L);
        customer.setAddress("Andhra Pradesh");

        com.app.zingbitemodels.OrderItem item1 = new com.app.zingbitemodels.OrderItem(375, 101, 2, 1900.0);
        com.app.zingbitemodels.OrderItem item2 = new com.app.zingbitemodels.OrderItem(375, 102, 2, 760.0);

        com.app.zingbitemodels.Menu menu1 = new com.app.zingbitemodels.Menu();
        menu1.setMenuId(101);
        menu1.setMenuName("Hyderabadi Chicken Biryani");
        menu1.setPrice(950.0);
        menu1.setFoodType("non-veg");

        com.app.zingbitemodels.Menu menu2 = new com.app.zingbitemodels.Menu();
        menu2.setMenuId(102);
        menu2.setMenuName("Paneer Butter Masala");
        menu2.setPrice(380.0);
        menu2.setFoodType("veg");

        JsonObject json = RestaurantAdminServlet.toOrderJson(
            order,
            Map.of(10, customer),
            Map.of(375, java.util.List.of(item1, item2)),
            Map.of(101, menu1, 102, menu2)
        );

        assertEquals("ZB-375", json.get("formattedId").getAsString());
        assertEquals("chanti", json.get("userName").getAsString());
        assertEquals(2, json.getAsJsonArray("items").size());

        JsonObject firstItem = json.getAsJsonArray("items").get(0).getAsJsonObject();
        assertEquals("Hyderabadi Chicken Biryani", firstItem.get("name").getAsString());
        assertEquals(2, firstItem.get("quantity").getAsInt());
        assertEquals(950.0, firstItem.get("price").getAsDouble());
        assertEquals(1900.0, firstItem.get("subTotal").getAsDouble());

        JsonObject secondItem = json.getAsJsonArray("items").get(1).getAsJsonObject();
        assertEquals("Paneer Butter Masala", secondItem.get("name").getAsString());
        assertEquals(2, secondItem.get("quantity").getAsInt());
        assertEquals(380.0, secondItem.get("price").getAsDouble());
        assertEquals(760.0, secondItem.get("subTotal").getAsDouble());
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
