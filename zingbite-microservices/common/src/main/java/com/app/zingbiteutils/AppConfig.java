package com.app.zingbiteutils;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Centralized runtime configuration lookup across environment variables and JVM properties.
 */
public final class AppConfig {

    private static final Logger LOGGER = LoggerFactory.getLogger(AppConfig.class);

    private AppConfig() {}

    public static String get(String key, String defaultValue) {
        if (key == null || key.isBlank()) {
            return defaultValue;
        }
        String value;
        if (Boolean.getBoolean("zingbite.test")) {
            value = System.getProperty(key);
            if (value == null || value.isBlank()) {
                value = System.getenv(key);
            }
        } else {
            value = System.getenv(key);
            if (value == null || value.isBlank()) {
                value = System.getProperty(key);
            }
        }
        return (value != null && !value.isBlank()) ? value.trim() : defaultValue;
    }

    public static double nonNegativeAmount(String key, double defaultValue) {
        String raw = get(key, null);
        if (raw == null) {
            return defaultValue;
        }
        try {
            double parsed = Double.parseDouble(raw);
            if (Double.isFinite(parsed) && parsed >= 0.0) {
                return parsed;
            }
            LOGGER.warn("Ignoring negative or non-finite config {}={}", key, raw);
        } catch (NumberFormatException e) {
            LOGGER.warn("Ignoring invalid numeric config {}={}", key, raw);
        }
        return defaultValue;
    }
}
