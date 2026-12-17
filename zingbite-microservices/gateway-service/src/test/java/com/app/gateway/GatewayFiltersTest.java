package com.app.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.connection.ReactiveRedisConnectionFactory;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

class GatewayFiltersTest {

    @Test
    void rateLimitStripsSpoofedHeaderAndNormalizesIpv6LoopbackProxy() {
        @SuppressWarnings("unchecked")
        ReactiveValueOperations<String, String> valueOps = mock(ReactiveValueOperations.class);
        when(valueOps.increment("ratelimit:203.0.113.5")).thenReturn(Mono.just(2L));
        StubReactiveStringRedisTemplate redisTemplate = new StubReactiveStringRedisTemplate(valueOps);
        redisTemplate.expiries.put("ratelimit:203.0.113.5", Duration.ofSeconds(-1));

        RateLimitFilter filter = new RateLimitFilter();
        ReflectionTestUtils.setField(filter, "redisTemplate", redisTemplate);
        ReflectionTestUtils.setField(filter, "limit", 100);
        ReflectionTestUtils.setField(filter, "durationMinutes", 1);
        ReflectionTestUtils.setField(filter, "trustForwardedHeaders", true);
        ReflectionTestUtils.setField(filter, "trustedProxies", "127.0.0.1,::1");

        MockServerHttpRequest request = MockServerHttpRequest.get("/zingbite/api/login")
                .remoteAddress(new InetSocketAddress("0:0:0:0:0:0:0:1", 51000))
                .header("X-ZingBite-Client-IP", "198.51.100.99")
                .header("X-Forwarded-For", "203.0.113.5, 127.0.0.1")
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        when(chain.filter(any(ServerWebExchange.class))).thenReturn(Mono.empty());

        filter.filter(exchange, chain).block();

        ArgumentCaptor<ServerWebExchange> captor = ArgumentCaptor.forClass(ServerWebExchange.class);
        verify(chain).filter(captor.capture());
        assertEquals("203.0.113.5", captor.getValue().getRequest().getHeaders().getFirst("X-ZingBite-Client-IP"));
        assertEquals(Duration.ofMinutes(1), redisTemplate.setExpiries.get("ratelimit:203.0.113.5"));
        assertEquals("98", exchange.getResponse().getHeaders().getFirst("X-RateLimit-Remaining"));
    }

    @Test
    void rateLimitReturns429WhenLimitExceeded() {
        @SuppressWarnings("unchecked")
        ReactiveValueOperations<String, String> valueOps = mock(ReactiveValueOperations.class);
        when(valueOps.increment("ratelimit:192.0.2.10")).thenReturn(Mono.just(101L));
        StubReactiveStringRedisTemplate redisTemplate = new StubReactiveStringRedisTemplate(valueOps);
        redisTemplate.expiries.put("ratelimit:192.0.2.10", Duration.ofSeconds(45));

        RateLimitFilter filter = new RateLimitFilter();
        ReflectionTestUtils.setField(filter, "redisTemplate", redisTemplate);
        ReflectionTestUtils.setField(filter, "limit", 100);
        ReflectionTestUtils.setField(filter, "durationMinutes", 1);
        ReflectionTestUtils.setField(filter, "trustForwardedHeaders", false);
        ReflectionTestUtils.setField(filter, "trustedProxies", "127.0.0.1,::1");

        MockServerHttpRequest request = MockServerHttpRequest.get("/zingbite/api/orders")
                .remoteAddress(new InetSocketAddress("192.0.2.10", 51000))
                .build();
        MockServerWebExchange exchange = MockServerWebExchange.from(request);

        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        filter.filter(exchange, chain).block();

        verify(chain, never()).filter(any(ServerWebExchange.class));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, exchange.getResponse().getStatusCode());
        assertEquals("0", exchange.getResponse().getHeaders().getFirst("X-RateLimit-Remaining"));
    }

    @Test
    void aiRateLimitOnlyAppliesToAiPrefixAndEnforcesLimit() {
        @SuppressWarnings("unchecked")
        ReactiveValueOperations<String, String> valueOps = mock(ReactiveValueOperations.class);
        when(valueOps.increment("ratelimit:ai:192.0.2.20")).thenReturn(Mono.just(16L));
        StubReactiveStringRedisTemplate redisTemplate = new StubReactiveStringRedisTemplate(valueOps);
        redisTemplate.expiries.put("ratelimit:ai:192.0.2.20", Duration.ofSeconds(30));

        AiRateLimitFilter filter = new AiRateLimitFilter();
        ReflectionTestUtils.setField(filter, "redisTemplate", redisTemplate);
        ReflectionTestUtils.setField(filter, "aiLimit", 15);
        ReflectionTestUtils.setField(filter, "aiDurationMinutes", 1);

        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        when(chain.filter(any(ServerWebExchange.class))).thenReturn(Mono.empty());

        MockServerWebExchange nonAiExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/zingbite/api/orders/api/ai/spoof")
                        .header("X-ZingBite-Client-IP", "192.0.2.20")
                        .build());
        filter.filter(nonAiExchange, chain).block();
        verify(valueOps, never()).increment(eq("ratelimit:ai:192.0.2.20"));

        MockServerWebExchange aiExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/zingbite/api/ai/assistant")
                        .header("X-ZingBite-Client-IP", "192.0.2.20")
                        .build());
        filter.filter(aiExchange, chain).block();
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, aiExchange.getResponse().getStatusCode());
    }

    @Test
    void spaFallbackHandlesMissingIndexAndValidNavigation() {
        SpaFallbackHandler missingHandler = new SpaFallbackHandler(new ClassPathResource("static/missing-index.html"));
        MockServerWebExchange missingExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/zingbite/restaurants")
                        .header(HttpHeaders.ACCEPT, MediaType.TEXT_HTML_VALUE)
                        .build());

        assertThrows(ResponseStatusException.class, () ->
                missingHandler.handle(missingExchange, new ResponseStatusException(HttpStatus.NOT_FOUND)).block());

        byte[] html = "<html><body>ZingBite</body></html>".getBytes(StandardCharsets.UTF_8);
        SpaFallbackHandler okHandler = new SpaFallbackHandler(new ByteArrayResource(html));
        MockServerWebExchange okExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/zingbite/restaurants")
                        .header(HttpHeaders.ACCEPT, MediaType.TEXT_HTML_VALUE)
                        .build());
        okHandler.handle(okExchange, new ResponseStatusException(HttpStatus.NOT_FOUND)).block();
        assertEquals(HttpStatus.OK, okExchange.getResponse().getStatusCode());
        assertFalse(okExchange.getResponse().getBodyAsString().block().isEmpty());

        MockServerWebExchange apiExchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/zingbite/api/unknown")
                        .header(HttpHeaders.ACCEPT, MediaType.TEXT_HTML_VALUE)
                        .build());
        assertThrows(ResponseStatusException.class, () ->
                okHandler.handle(apiExchange, new ResponseStatusException(HttpStatus.NOT_FOUND)).block());
    }

    @Test
    void publicConfigControllerReturnsConfiguredKeyWithoutCaching() {
        String prev = System.getProperty("VITE_RAZORPAY_KEY_ID");
        try {
            System.setProperty("VITE_RAZORPAY_KEY_ID", "rzp_test_unit_123");
            PublicConfigController controller = new PublicConfigController();
            var response = controller.getPublicConfig().block();
            assertEquals(HttpStatus.OK, response.getStatusCode());
            assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
            assertEquals("rzp_test_unit_123", response.getBody().get("razorpayKeyId"));
        } finally {
            if (prev == null) {
                System.clearProperty("VITE_RAZORPAY_KEY_ID");
            } else {
                System.setProperty("VITE_RAZORPAY_KEY_ID", prev);
            }
        }
    }

    private static final class StubReactiveStringRedisTemplate extends ReactiveStringRedisTemplate {
        private final ReactiveValueOperations<String, String> valueOps;
        final Map<String, Duration> expiries = new HashMap<>();
        final Map<String, Duration> setExpiries = new HashMap<>();

        StubReactiveStringRedisTemplate(ReactiveValueOperations<String, String> valueOps) {
            super(mock(ReactiveRedisConnectionFactory.class));
            this.valueOps = valueOps;
        }

        @Override
        public ReactiveValueOperations<String, String> opsForValue() {
            return valueOps;
        }

        @Override
        public Mono<Duration> getExpire(String key) {
            return Mono.justOrEmpty(expiries.get(key));
        }

        @Override
        public Mono<Boolean> expire(String key, Duration timeout) {
            setExpiries.put(key, timeout);
            expiries.put(key, timeout);
            return Mono.just(true);
        }
    }
}
