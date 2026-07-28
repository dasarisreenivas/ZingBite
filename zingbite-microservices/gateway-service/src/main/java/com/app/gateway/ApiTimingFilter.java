package com.app.gateway;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

@Component
public class ApiTimingFilter implements GlobalFilter, Ordered {
    private static final Logger LOGGER = LoggerFactory.getLogger(ApiTimingFilter.class);

    @Value("${api.timing.slow-ms:1000}")
    private long slowMs;

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getURI().getPath();
        if (!path.startsWith("/zingbite/api/")) {
            return chain.filter(exchange);
        }

        long started = System.nanoTime();
        ServerHttpResponse response = exchange.getResponse();
        response.beforeCommit(() -> {
            long elapsedMs = elapsedMs(started);
            response.getHeaders().set("X-ZingBite-Response-Time-Ms", String.valueOf(elapsedMs));
            return Mono.empty();
        });

        return chain.filter(exchange).doFinally(signal -> {
            long elapsedMs = elapsedMs(started);
            if (elapsedMs >= slowMs) {
                LOGGER.warn("[ApiTiming] {} {} -> {} in {}ms",
                        exchange.getRequest().getMethod(),
                        path,
                        response.getStatusCode(),
                        elapsedMs);
            }
        });
    }

    private long elapsedMs(long started) {
        return (System.nanoTime() - started) / 1_000_000;
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
