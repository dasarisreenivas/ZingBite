package com.app.zingbiteutils;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.api.sync.RedisCommands;

/**
 * High-performance In-Memory Redis Caching Service
 * Provides sub-millisecond read/write speeds for user recent orders, menus, and home data.
 */
public class RedisCacheService {
    private static final Logger LOGGER = LoggerFactory.getLogger(RedisCacheService.class);

    private static final RedisCacheService INSTANCE = new RedisCacheService();

    public static RedisCacheService getInstance() {
        return INSTANCE;
    }

    private RedisClient redisClient;
    private StatefulRedisConnection<String, String> connection;
    private final Map<String, String> localFallbackCache = new ConcurrentHashMap<>();

    private RedisCacheService() {
        initializeRedis();
    }

    private void initializeRedis() {
        try {
            String host = getConfig("ZINGBITE_REDIS_HOST", "127.0.0.1");
            int port = Integer.parseInt(getConfig("ZINGBITE_REDIS_PORT", "6379"));
            RedisURI redisUri = RedisURI.Builder.redis(host, port)
                    .withTimeout(Duration.ofMillis(500))
                    .build();

            redisClient = RedisClient.create(redisUri);
            connection = redisClient.connect();
            LOGGER.info("[RedisCacheService] Connected to Redis cache at {}:{}", host, port);
        } catch (Exception ex) {
            connection = null;
            if (redisClient != null) {
                try {
                    redisClient.shutdown();
                } catch (Exception ignored) {}
                redisClient = null;
            }
            LOGGER.warn("[RedisCacheService] Redis unavailable; falling back to local memory cache: {}", ex.getMessage());
        }
    }

    private String getConfig(String envKey, String defaultValue) {
        String env = System.getenv(envKey);
        return env != null && !env.trim().isEmpty() ? env.trim() : defaultValue;
    }

    /**
     * Gets cached JSON string in < 1ms.
     */
    public String get(String key) {
        if (key == null) return null;
        if (connection != null && connection.isOpen()) {
            try {
                RedisCommands<String, String> sync = connection.sync();
                return sync.get(key);
            } catch (Exception e) {
                LOGGER.warn("[RedisCacheService] Error reading key {}: {}", key, e.getMessage());
            }
        }
        return localFallbackCache.get(key);
    }

    /**
     * Sets cached JSON string with TTL.
     */
    public void set(String key, String value, long ttlSeconds) {
        if (key == null || value == null) return;
        if (connection != null && connection.isOpen()) {
            try {
                RedisCommands<String, String> sync = connection.sync();
                if (ttlSeconds > 0) {
                    sync.setex(key, ttlSeconds, value);
                } else {
                    sync.set(key, value);
                }
                return;
            } catch (Exception e) {
                LOGGER.warn("[RedisCacheService] Error writing key {}: {}", key, e.getMessage());
            }
        }
        localFallbackCache.put(key, value);
    }

    /**
     * Invalidates a cache key.
     */
    public void del(String key) {
        if (key == null) return;
        localFallbackCache.remove(key);
        if (connection != null && connection.isOpen()) {
            try {
                connection.sync().del(key);
            } catch (Exception e) {
                LOGGER.warn("[RedisCacheService] Error deleting key {}: {}", key, e.getMessage());
            }
        }
    }

    /**
     * Invalidates all keys matching a pattern (e.g., "zingbite:user:orders:42*").
     */
    public void delPattern(String pattern) {
        if (pattern == null) return;
        localFallbackCache.keySet().removeIf(k -> k.startsWith(pattern.replace("*", "")));
        if (connection != null && connection.isOpen()) {
            try {
                RedisCommands<String, String> sync = connection.sync();
                List<String> keys = sync.keys(pattern);
                if (keys != null && !keys.isEmpty()) {
                    sync.del(keys.toArray(new String[0]));
                }
            } catch (Exception e) {
                LOGGER.warn("[RedisCacheService] Error deleting keys pattern {}: {}", pattern, e.getMessage());
            }
        }
    }
}
