package com.abdaalrana.arena.auth;

import jakarta.servlet.http.HttpServletRequest;

/** Read routes anyone may call without signing in (PLAN.md 6.2). Shared by SecurityConfig and the gate. */
public final class PublicRoutes {

    /** Path prefixes whose GETs (and HEADs) are public: core reads and every game module's reads. */
    private static final String[] PREFIXES = {"/v1/games", "/v1/leagues", "/v1/players", "/v1/mlbb"};

    /**
     * Reads under a public prefix that still need sign-in: hero portraits and spell icons are Moonton's artwork
     * (PLAN.md 10), and the guide carries the game's skill text and icons.
     */
    private static final String[] SIGNED_IN_PREFIXES = {"/v1/mlbb/portraits", "/v1/mlbb/spell-icons", "/v1/mlbb/guide"};

    /** The signed-in-only reads as ant patterns, for SecurityConfig (matched before PUBLIC_GETS). */
    public static final String[] SIGNED_IN_GETS = {"/v1/mlbb/portraits/**", "/v1/mlbb/spell-icons/**", "/v1/mlbb/guide", "/v1/mlbb/guide/**"};

    /** The same as ant patterns, for SecurityConfig. */
    public static final String[] PUBLIC_GETS = patterns();

    private PublicRoutes() {
    }

    private static String[] patterns() {
        String[] out = new String[PREFIXES.length * 2];
        for (int i = 0; i < PREFIXES.length; i++) {
            out[i * 2] = PREFIXES[i];
            out[i * 2 + 1] = PREFIXES[i] + "/**";
        }
        return out;
    }

    static boolean isPublicGet(HttpServletRequest request) {
        String method = request.getMethod();
        if (!"GET".equals(method) && !"HEAD".equals(method)) return false;
        String path = request.getRequestURI().substring(request.getContextPath().length());
        for (String prefix : SIGNED_IN_PREFIXES) {
            if (path.equals(prefix) || path.startsWith(prefix + "/")) return false;
        }
        for (String prefix : PREFIXES) {
            if (path.equals(prefix) || path.startsWith(prefix + "/")) return true;
        }
        return false;
    }

    /** What a user who must change their password may still call (PLAN.md 6.1). */
    static boolean allowedWhilePasswordChangeRequired(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.startsWith("/v1/auth/") || ("GET".equals(request.getMethod()) && path.equals("/v1/me"))
                || isPublicGet(request);
    }
}
