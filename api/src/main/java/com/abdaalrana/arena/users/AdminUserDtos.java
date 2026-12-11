package com.abdaalrana.arena.users;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;

/** Bodies for /v1/admin/users (PLAN.md 6.4). A user is a player; the login is optional. */
public final class AdminUserDtos {

    public static final String NAME_PATTERN = "[\\p{L}\\p{N} .'_-]{1,40}";

    private AdminUserDtos() {
    }

    public record AdminUser(Long id, String name, @ApiNullable String username, UserRole role, boolean hasLogin,
            boolean mustChangePassword, boolean disabled, @ApiNullable Instant lastLoginAt, long activeSessions) {
    }

    /** Gives an existing player a login. */
    public record GiveLoginRequest(@NotBlank @Size(max = 64) String username, @NotNull UserRole role) {
    }

    public record UpdateUserRequest(
            @ApiNullable @Pattern(regexp = NAME_PATTERN, message = "letters, digits, spaces and .'_- only") String name,
            @ApiNullable UserRole role,
            @ApiNullable Boolean disabled) {
    }

    /** The temporary password is shown once and never stored in plain text. */
    public record LoginGiven(AdminUser user, String temporaryPassword) {
    }

    public record TemporaryPassword(String temporaryPassword) {
    }
}
