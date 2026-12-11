package com.abdaalrana.arena.auth;

import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

/**
 * The signed-in player for this request, loaded fresh from the database by AccountGateFilter.
 * id is both the login and the player in matches (a user is the player).
 */
public record AuthUser(Long id, String name, UserRole role) {

    public static AuthUser of(UserAccount user) {
        return new AuthUser(user.getId(), user.getName(), user.getRole());
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }
}
