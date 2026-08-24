package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Date;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.Restaurant;
import com.google.gson.JsonObject;

class MenuServletTest {
    @Test
    void comboConstituentsUseBulkRows() {
        Menu combo = new Menu();
        combo.setMenuId(5);
        combo.setType("COMBO");
        Menu regular = new Menu();
        regular.setMenuId(6);
        regular.setType("ITEM");

        MenuServlet.applyComboConstituents(
                List.of(combo, regular),
                List.of(new Object[] {5, 11}, new Object[] {5, 12}));

        assertEquals(List.of(11, 12), combo.getConstituentItems());
        assertEquals(List.of(), regular.getConstituentItems());
    }

    @Test
    void menuJsonUsesLiveSortingMetadata() {
        Restaurant restaurant = new Restaurant();
        restaurant.setRating(4.8f);
        Menu combo = new Menu(restaurant, "Lunch Combo", 150, "Value meal", true, "/combo.jpg");
        combo.setMenuId(3);
        combo.setType("COMBO");
        combo.setPreparationTime(18);
        combo.setCreatedAt(new Date(1_000));
        combo.setConstituentItems(List.of(1, 2));

        JsonObject json = MenuServlet.toMenuJson(
                combo,
                Map.of(3, 25L),
                Map.of(3, 1),
                Map.of(1, 100.0, 2, 100.0, 3, 150.0),
                50);

        assertEquals(18, json.get("deliveryTime").getAsInt());
        assertEquals("veg", json.get("foodType").getAsString());
        assertEquals(25, json.get("orderCount").getAsLong());
        assertEquals(50, json.get("popularity").getAsLong());
        assertEquals(25.0, json.get("discount").getAsDouble());
        assertEquals(4.8, json.get("rating").getAsDouble(), 0.001);
    }

    @Test
    void recommendationRanksFollowCompletedOrderCounts() {
        Menu first = new Menu();
        first.setMenuId(1);
        Menu second = new Menu();
        second.setMenuId(2);

        Map<Integer, Integer> ranks = MenuServlet.buildRecommendedRanks(
                List.of(first, second),
                Map.of(1, 2L, 2, 9L));

        assertEquals(2, ranks.get(1));
        assertEquals(1, ranks.get(2));
    }
}
