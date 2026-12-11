package com.abdaalrana.arena.auth;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;

import com.abdaalrana.arena.users.UserRole;

/** Request and response bodies for /v1/auth and /v1/me (PLAN.md 6.1). */
public final class AuthDtos {

    private AuthDtos() {
    }

    public record LoginRequest(
            @NotBlank @Size(max = 64) String username,
            @NotBlank @Size(max = 256) String password,
            @ApiNullable @Size(max = 60) String deviceName) {
    }

    public record RefreshRequest(@NotBlank @Size(max = 200) String refreshToken) {
    }

    public record PasswordChangeRequest(
            @NotBlank @Size(max = 256) String currentPassword,
            @NotBlank @Size(max = 256) String newPassword,
            @ApiNullable @Size(max = 60) String deviceName) {
    }

    public record PersonRef(Long id, String name) {
    }

    public record Me(Long id, String username, UserRole role, @ApiNullable PersonRef person,
            boolean mustChangePassword) {
    }

    public record TokenResponse(String accessToken, Instant accessTokenExpiresAt, String refreshToken, Me user) {
    }
}
