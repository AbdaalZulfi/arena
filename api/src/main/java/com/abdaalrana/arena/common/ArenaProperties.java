package com.abdaalrana.arena.common;

import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Everything under {@code arena.*} in application.yml. Values come from env vars (PLAN.md 4.4). */
@ConfigurationProperties("arena")
public record ArenaProperties(
        String publicUrl,
        String uploadDir,
        Jwt jwt,
        BootstrapAdmin bootstrapAdmin,
        Connectors connectors,
        RateLimits rateLimits,
        /** Browser origins allowed to call the API (dev web preview only; phones need none). Empty = CORS off. */
        List<String> corsOrigins) {

    public record Jwt(String secret, Duration accessTtl, Duration refreshTtl) {
    }

    /** First-start admin (PLAN.md 3.1). Ignored once any admin exists. */
    public record BootstrapAdmin(String username, String password, String person) {

        public boolean isConfigured() {
            return username != null && !username.isBlank() && password != null && !password.isBlank();
        }
    }

    /** mlbb: the account connector (milestone 11). mlbbHeroes: the hero list and portrait sync. */
    public record Connectors(boolean mlbb, MlbbHeroes mlbbHeroes, MlbbGameTexts mlbbGameTexts) {
    }

    /**
     * Where the game's words for items, battle spells and talents are read from (the Rone Arena API's base
     * URL, ending in /api). Empty = off. userAgent: sent with each read; empty = the one our hero sync uses.
     */
    public record MlbbGameTexts(String url, String userAgent) {
    }

    /**
     * Where the hero sync reads Moonton's public hero list (a POST URL) and the only hosts portraits may
     * be downloaded from. Empty list URL = sync off; the app shows initials. gap = pause between calls.
     * spellIcons: where each battle spell's icon is, "Name=https://…,Name=https://…" (its host in portraitHosts).
     * guideIcons: the same for the guide's items and talents, by catalogue key ("golden-staff=https://…").
     */
    public record MlbbHeroes(String listUrl, List<String> portraitHosts, Duration gap, String spellIcons, String guideIcons) {

        public boolean listConfigured() {
            return listUrl != null && !listUrl.isBlank();
        }
    }

    /** PLAN.md 6.1: login failures per username and attempts per IP per 15 min; writes per user per minute. */
    public record RateLimits(int loginFailuresPerUser, int loginAttemptsPerIp, int writesPerMinute) {
    }
}
