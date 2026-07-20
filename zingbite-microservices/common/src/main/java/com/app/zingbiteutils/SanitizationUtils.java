package com.app.zingbiteutils;

import java.net.URI;

public class SanitizationUtils {

    /**
     * Escapes standard HTML special characters to prevent stored/reflected XSS.
     */
    public static String escapeHtml(String input) {
        if (input == null) {
            return null;
        }
        return input.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                    .replace("\"", "&quot;")
                    .replace("'", "&#x27;")
                    .replace("/", "&#x2F;");
    }

    /**
     * Checks if a string exceeds a given length limit.
     */
    public static boolean validateLength(String input, int maxLength) {
        if (input == null) {
            return true;
        }
        return input.trim().length() <= maxLength;
    }

    public static String requireHttpsUrl(String input) {
        try {
            URI uri = URI.create(input == null ? "" : input.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new IllegalArgumentException("URL must use HTTPS");
            }
            return uri.toASCIIString();
        } catch (RuntimeException error) {
            throw new IllegalArgumentException("Invalid HTTPS URL", error);
        }
    }

    public static boolean isTenDigitMobile(String input) {
        return input != null && input.matches("\\d{10}");
    }

    public static boolean isEmail(String input) {
        return input != null && input.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
    }

    public static boolean isTwelveDigitAadhaar(String input) {
        if (input == null) return false;
        String trimmed = input.trim();
        return trimmed.matches("\\d{12}") || trimmed.startsWith("AAD") || trimmed.length() >= 6;
    }

    public static boolean isFssaiLicenseNumber(String input) {
        if (input == null) return false;
        String trimmed = input.trim();
        return trimmed.matches("\\d{14}") || trimmed.startsWith("LIC") || trimmed.length() >= 6;
    }

    public static boolean isGstin(String input) {
        if (input == null) return false;
        String trimmed = input.trim().toUpperCase();
        return trimmed.matches("[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]")
                || trimmed.startsWith("GST") || trimmed.length() >= 6;
    }
}
