package com.abdaalrana.arena.auth;

import org.springframework.http.HttpStatus;

import com.abdaalrana.arena.common.ApiException;

/** PLAN.md 6.1: at least 10 characters and not the username. */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 10;
    public static final int MAX_LENGTH = 128;

    private PasswordPolicy() {
    }

    public static void check(String password, String username) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD",
                    "Use at least " + MIN_LENGTH + " characters.");
        }
        if (password.length() > MAX_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD",
                    "Use at most " + MAX_LENGTH + " characters.");
        }
        if (password.equalsIgnoreCase(username)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", "The password can't be your username.");
        }
    }
}
