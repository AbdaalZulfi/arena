package com.abdaalrana.arena.auth;

import java.io.IOException;
import java.time.Duration;
import java.util.Set;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import com.abdaalrana.arena.common.RateLimiter;

/** 60 writes per minute per signed-in user (PLAN.md 6.1). Runs right after AccountGateFilter. */
public class WriteRateLimitFilter extends OncePerRequestFilter {

    private static final Set<String> READS = Set.of("GET", "HEAD", "OPTIONS");

    private final RateLimiter limiter;
    private final int perMinute;
    private final JsonErrors errors;

    public WriteRateLimitFilter(RateLimiter limiter, int perMinute, JsonErrors errors) {
        this.limiter = limiter;
        this.perMinute = perMinute;
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!READS.contains(request.getMethod()) && auth != null && auth.getPrincipal() instanceof AuthUser user
                && !limiter.tryAcquire("writes:" + user.id(), perMinute, Duration.ofMinutes(1))) {
            response.setHeader("Retry-After", "60");
            errors.write(response, 429, "TOO_MANY_REQUESTS", "Slow down a little and try again in a minute.");
            return;
        }
        chain.doFilter(request, response);
    }
}
