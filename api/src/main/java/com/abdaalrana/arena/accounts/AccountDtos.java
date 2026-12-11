package com.abdaalrana.arena.accounts;

import java.time.Instant;
import java.util.Map;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.abdaalrana.arena.common.ApiNullable;

/** A player's game tag (PLAN.md 11 step 5). Only the player and the admin ever see the fields. */
public final class AccountDtos {

    private AccountDtos() {
    }

    /** The game's account fields, e.g. MLBB { "roleId": "12345678", "zoneId": "1234" }. */
    public record SaveAccountRequest(@NotNull @Size(max = 6) Map<String, @Size(max = 32) String> fields) {
    }

    /**
     * status: "unlinked" (tag saved, no game sign-in yet), "linked" (our server holds a game session) or
     * "needs_relink" (that session expired). The session itself is never returned.
     */
    public record AccountDto(String gameId, Map<String, String> fields, String status, @ApiNullable String displayName,
            @ApiNullable String rank, Instant savedAt) {
    }
}
