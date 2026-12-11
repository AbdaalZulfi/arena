package com.abdaalrana.arena.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthDtos.LoginRequest;
import com.abdaalrana.arena.auth.AuthDtos.Me;
import com.abdaalrana.arena.auth.AuthDtos.PasswordChangeRequest;
import com.abdaalrana.arena.auth.AuthDtos.RefreshRequest;
import com.abdaalrana.arena.auth.AuthDtos.TokenResponse;

@RestController
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/v1/auth/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request) {
        // The real client address: Tomcat applies X-Forwarded-For from the trusted local proxy.
        return auth.login(body.username(), body.password(), body.deviceName(), request.getRemoteAddr());
    }

    @PostMapping("/v1/auth/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest body) {
        return auth.refresh(body.refreshToken());
    }

    @PostMapping("/v1/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@AuthenticationPrincipal AuthUser user, @Valid @RequestBody RefreshRequest body) {
        auth.logout(body.refreshToken(), user.id());
    }

    @PutMapping("/v1/auth/password")
    public TokenResponse changePassword(@AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody PasswordChangeRequest body) {
        return auth.changePassword(user.id(), body.currentPassword(), body.newPassword(), body.deviceName());
    }

    @GetMapping("/v1/me")
    public Me me(@AuthenticationPrincipal AuthUser user) {
        return auth.me(user.id());
    }
}
