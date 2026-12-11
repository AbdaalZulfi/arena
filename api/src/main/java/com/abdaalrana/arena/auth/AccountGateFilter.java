package com.abdaalrana.arena.auth;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;

/**
 * Runs after the JWT is verified. Loads the user from the database on every request, so a disabled
 * account, a role change or a password reset takes effect immediately rather than when the
 * 15-minute access token expires. Also enforces the must-change-password gate (PLAN.md 6.1).
 * Not a Spring bean on purpose: it is added to the security chain only, never to the servlet chain.
 */
public class AccountGateFilter extends OncePerRequestFilter {

    /** Read by RequestLogFilter, which runs outside the security chain. */
    public static final String USER_ID_ATTRIBUTE = "arena.userId";

    private final UserRepository users;
    private final JsonErrors errors;

    public AccountGateFilter(UserRepository users, JsonErrors errors) {
        this.users = users;
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            Long userId = parseId(jwt.getToken().getSubject());
            UserAccount user = userId == null ? null : users.findById(userId).orElse(null);
            if (user == null || user.isDisabled()) {
                SecurityContextHolder.clearContext();
                errors.write(response, 401, user == null ? "INVALID_SESSION" : "ACCOUNT_DISABLED",
                        user == null ? "Your session has ended. Sign in again." : "This account is disabled.");
                return;
            }
            var authorities = List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()));
            var replaced = new UsernamePasswordAuthenticationToken(AuthUser.of(user), jwt.getToken(), authorities);
            SecurityContextHolder.getContext().setAuthentication(replaced);
            request.setAttribute(USER_ID_ATTRIBUTE, user.getId());

            if (user.isMustChangePassword() && !PublicRoutes.allowedWhilePasswordChangeRequired(request)) {
                errors.write(response, 403, "PASSWORD_CHANGE_REQUIRED", "Choose a new password first.");
                return;
            }
        }
        chain.doFilter(request, response);
    }

    private static Long parseId(String subject) {
        try {
            return Long.valueOf(subject);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
