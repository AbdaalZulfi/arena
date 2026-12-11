package com.abdaalrana.arena.auth;

import jakarta.servlet.http.HttpServletRequest;

/** Read routes anyone may call without signing in (PLAN.md 6.2). Shared by SecurityConfig and the gate. */
public final class PublicRoutes {

    /** Ant-style patterns for GET requests. */
    public static final String[] PUBLIC_GETS = {"/v1/games", "/v1/games/**", "/v1/leagues", "/v1/leagues/**", "/v1/people",
            "/v1/people/**"};

    private PublicRoutes() {
    }

    static boolean isPublicGet(HttpServletRequest request) {
        if (!"GET".equals(request.getMethod())) return false;
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.equals("/v1/games") || path.startsWith("/v1/games/")
                || path.equals("/v1/leagues") || path.startsWith("/v1/leagues/")
                || path.equals("/v1/people") || path.startsWith("/v1/people/");
    }

    /** What a user who must change their password may still call (PLAN.md 6.1). */
    static boolean allowedWhilePasswordChangeRequired(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.startsWith("/v1/auth/") || ("GET".equals(request.getMethod()) && path.equals("/v1/me"))
                || isPublicGet(request);
    }
}
