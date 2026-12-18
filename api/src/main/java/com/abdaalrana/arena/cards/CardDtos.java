package com.abdaalrana.arena.cards;

import java.time.Instant;

import com.abdaalrana.arena.cards.power.CardPower;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.common.ApiNullable;

public final class CardDtos {

    /**
     * One of your packs: the tournament it came from, the card it's for, and once scratched (openedAt)
     * whether the card was inside (won).
     */
    public record PackDto(Long id, Long tournamentId, String title, CardRefDto card, Instant createdAt, @ApiNullable Instant openedAt,
            @ApiNullable Boolean won) {
    }

    private CardDtos() {
    }

    /**
     * A power card of the deck (PLAN.md 3.9). Never who holds it (user decision 2026-12-17: nobody knows
     * your cards). kind: luck, rival, role or guard; rarity: common, rare, epic, legendary or ghost (its
     * finish); cooldown: tournament, season, week, final or title_fight; oneIn: how often it's on the
     * line when nobody holds it; play: how it's played.
     */
    public record CardDto(Long id, String key, String name, String kind, String rarity, Long titleId, String title,
            String description, String cooldown, int oneIn, PlayDto play) {
    }

    /**
     * How a card is played, from its power. timing: game (in a game, before you pick), answer (only as an
     * answer to a card played on you) or outside (from your cards, outside a game). In a game: target
     * (self or opponent), choose (nothing, their_hero or role), mirrorable. Outside: prompt, the question
     * its choices answer.
     */
    public record PlayDto(String timing, @ApiNullable String target, @ApiNullable String choose, boolean mirrorable,
            @ApiNullable String prompt) {

        static PlayDto of(CardPower power) {
            return switch (power) {
                case GamePower g -> new PlayDto("game", g.target().name().toLowerCase(), g.choose().name().toLowerCase(), g.mirrorable(), null);
                case OutsidePower o -> new PlayDto("outside", null, null, false, o.prompt());
                default -> new PlayDto(power.timing().name().toLowerCase(), null, null, false, null);
            };
        }
    }

    /** One of your own cards: since when, and where you won it (null: given at release). */
    public record MyCardDto(Long cardId, Instant since, @ApiNullable Long wonInTournamentId, @ApiNullable String wonIn) {
    }

    /** A card named on a tournament: the one on the line. */
    public record CardRefDto(Long id, String key, String name, String kind) {
    }
}
