package com.abdaalrana.arena.users;

import java.util.Locale;
import java.util.regex.Pattern;

/** Username rules from PLAN.md 3.1: 3-24 chars of a-z 0-9 _ . , compared case-insensitively. */
public final class Usernames {

    private static final Pattern VALID = Pattern.compile("[a-z0-9_.]{3,24}");

    private Usernames() {
    }

    public static String normalize(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    public static boolean isValid(String normalized) {
        return VALID.matcher(normalized).matches();
    }
}
