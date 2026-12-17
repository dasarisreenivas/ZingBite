package com.app.gateway;

import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * Exposes safe, non-secret public browser configuration at runtime so container deployments
 * do not rely solely on compile-time Vite environment variables.
 */
@RestController
public class PublicConfigController {

    @GetMapping(
            value = {"/zingbite/api/public-config", "/api/public-config"},
            produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ResponseEntity<Map<String, String>>> getPublicConfig() {
        String keyId = resolveConfig("VITE_RAZORPAY_KEY_ID");
        if (keyId.isEmpty()) {
            keyId = resolveConfig("RAZORPAY_KEY_ID");
        }
        return Mono.just(ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("razorpayKeyId", keyId)));
    }

    private String resolveConfig(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            value = System.getProperty(name);
        }
        return value != null ? value.trim() : "";
    }
}
