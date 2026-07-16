package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class SanitizationUtilsTest {
    @Test
    void acceptsHttpsAndRejectsExecutableSchemes() {
        assertEquals("https://example.com/resume.pdf",
                SanitizationUtils.requireHttpsUrl("https://example.com/resume.pdf"));
        assertThrows(IllegalArgumentException.class,
                () -> SanitizationUtils.requireHttpsUrl("javascript:alert(1)"));
        assertThrows(IllegalArgumentException.class,
                () -> SanitizationUtils.requireHttpsUrl("data:text/html,boom"));
    }

    @Test
    void validatesApplicationIdentifiers() {
        assertTrue(SanitizationUtils.isTenDigitMobile("9876543210"));
        assertFalse(SanitizationUtils.isTenDigitMobile("98765"));
        assertTrue(SanitizationUtils.isEmail("partner@example.com"));
        assertFalse(SanitizationUtils.isEmail("partner.example.com"));
        assertTrue(SanitizationUtils.isFssaiLicenseNumber("12345678901234"));
        assertTrue(SanitizationUtils.isTwelveDigitAadhaar("123456789012"));
        assertTrue(SanitizationUtils.isGstin("29ABCDE1234F1Z5"));
        assertFalse(SanitizationUtils.isGstin("29ABCDE1234"));
    }
}
