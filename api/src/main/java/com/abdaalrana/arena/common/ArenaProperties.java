package com.abdaalrana.arena.common;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Everything under {@code arena.*} in application.yml. Values come from env vars (PLAN.md 4.4). */
@ConfigurationProperties("arena")
public record ArenaProperties(
        String publicUrl,
        Jwt jwt,
        BootstrapAdmin bootstrapAdmin,
        Connectors connectors) {

    public record Jwt(String secret, Duration accessTtl, Duration refreshTtl) {
    }

    /** First-start admin (PLAN.md 3.1). Ignored once any admin exists. */
    public record BootstrapAdmin(String username, String password, String person) {

        public boolean isConfigured() {
            return username != null && !username.isBlank() && password != null && !password.isBlank();
        }
    }

    public record Connectors(boolean mlbb) {
    }
}
