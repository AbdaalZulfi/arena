package com.abdaalrana.arena.cards;

import java.time.Instant;

import com.abdaalrana.arena.common.ApiNullable;

public final class CardDtos {

    private CardDtos() {
    }

    /**
     * A power card of the deck (PLAN.md 3.9). Never who holds it (user decision 2026-12-17: nobody knows
     * your cards). kind: luck, rival, role or guard; rarity: common, rare, epic or legendary; cooldown:
     * tournament, season, week, final or title_fight.
     */
    public record CardDto(Long id, String key, String name, String kind, String rarity, Long titleId, String title,
            String description, String cooldown) {
    }

    /** One of your own cards: since when, and where you won it (null: given at release). */
    public record MyCardDto(Long cardId, Instant since, @ApiNullable Long wonInTournamentId, @ApiNullable String wonIn) {
    }

    /** A card named on a tournament: the one on the line. */
    public record CardRefDto(Long id, String key, String name, String kind) {
    }
}
