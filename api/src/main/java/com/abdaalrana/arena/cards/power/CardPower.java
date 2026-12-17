package com.abdaalrana.arena.cards.power;

/**
 * What a power card does (PLAN.md 3.9; owner decision 2026-12-18: one class per card). Every card in a
 * game's deck (seed/&lt;game&gt;/cards.csv) has exactly one power, a Spring bean found by its key. A card
 * is played at one of three moments, and implements the interface for it: {@link GamePower} (in a game,
 * before you pick your hero), {@link AnswerPower} (only as an answer to a card played on you) or
 * {@link OutsidePower} (from your cards, outside a game). The rules every card shares (you hold it,
 * its cooldown, one card a game, Ward, undo, the record and the push) are core's, in CardPlays: a power
 * says only what is its own.
 */
public interface CardPower {

    /** The card's key in the deck. */
    String key();

    /** The game module it belongs to, or null for a card that works in every game. */
    default String gameId() {
        return null;
    }

    Timing timing();

    /** When a card is played. */
    enum Timing {
        GAME, ANSWER, OUTSIDE
    }
}
