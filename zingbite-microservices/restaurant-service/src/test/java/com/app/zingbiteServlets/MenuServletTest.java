package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.Menu;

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
}
