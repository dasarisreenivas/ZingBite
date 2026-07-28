package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.User;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

class OrderQueryServiceTest {
    @Test
    void itemJsonUsesBulkLoadedMenuNamesAndTestComboAlias() {
        User testUser = new User();
        testUser.setEmail("asha@example.com");

        Menu combo = new Menu();
        combo.setMenuId(7);
        combo.setMenuName("Family Combo");
        combo.setType("COMBO");

        JsonArray items = new OrderQueryService().toItemsJson(
                testUser,
                List.of(new OrderItem(42, 7, 2, 300)),
                Map.of(7, combo));

        JsonObject item = items.get(0).getAsJsonObject();
        assertEquals(888, item.get("id").getAsInt());
        assertEquals("Family Combo", item.get("name").getAsString());
        assertEquals(150.0, item.get("price").getAsDouble());
    }
}
