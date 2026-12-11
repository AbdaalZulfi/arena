package com.abdaalrana.arena.common;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.abdaalrana.arena.auth.AccountGateFilter;

/**
 * One line per request: method, path, status, time and user id. Deliberately never logs headers,
 * bodies or query strings, so passwords, tokens, refresh tokens and MLBB codes can't end up in the
 * logs (PLAN.md 11, step 6). Runs outside Spring Security so it sees every response, 401s included.
 */
@Component
@Order(-200)
public class RequestLogFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger("arena.requests");

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getRequestURI().startsWith("/actuator/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long start = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            Object userId = request.getAttribute(AccountGateFilter.USER_ID_ATTRIBUTE);
            log.info("{} {} {} {}ms user={}", request.getMethod(), request.getRequestURI(), response.getStatus(),
                    (System.nanoTime() - start) / 1_000_000, userId == null ? "-" : userId);
        }
    }
}
