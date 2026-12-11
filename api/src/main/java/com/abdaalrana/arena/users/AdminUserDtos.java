package com.abdaalrana.arena.users;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;

import com.abdaalrana.arena.auth.AuthDtos.PersonRef;

/** Bodies for /v1/admin/users (PLAN.md 6.4). */
public final class AdminUserDtos {

    private AdminUserDtos() {
    }

    public record AdminUser(Long id, String username, UserRole role, @ApiNullable PersonRef person,
            boolean mustChangePassword,
            boolean disabled, @ApiNullable Instant lastLoginAt, long activeSessions) {
    }

    /** Give personId to link an existing player, or newPersonName to create one. A PLAYER needs one of them. */
    public record CreateUserRequest(
            @NotBlank @Size(max = 64) String username,
            @NotNull UserRole role,
            @ApiNullable Long personId,
            @ApiNullable @Size(max = 40) String newPersonName) {
    }

    public record UpdateUserRequest(@ApiNullable UserRole role, @ApiNullable Long personId,
            @ApiNullable Boolean disabled) {
    }

    /** The temporary password is shown once and never stored in plain text. */
    public record CreatedUser(AdminUser user, String temporaryPassword) {
    }

    public record TemporaryPassword(String temporaryPassword) {
    }
}
