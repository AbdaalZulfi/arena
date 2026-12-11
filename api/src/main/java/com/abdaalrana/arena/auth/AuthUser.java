package com.abdaalrana.arena.auth;

import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

/** The signed-in user for this request, loaded fresh from the database by AccountGateFilter. */
public record AuthUser(Long id, String username, UserRole role, Long personId) {

    public static AuthUser of(UserAccount user) {
        return new AuthUser(user.getId(), user.getUsername(), user.getRole(), user.getPersonId());
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }
}
