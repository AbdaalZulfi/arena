package com.abdaalrana.arena.cards.power;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * What a card play changed, written by its power as it acts and stored with the play (card_effects), one
 * row per change. Private: a blind card's hero is named here, never in the play's summary.
 */
public final class Effects {

    public enum Kind {
        /** A hero left the user's hand. */
        HERO_TAKEN,
        /** A hero joined the user's hand. */
        HERO_ADDED,
        /** A hero of the user's hand was copied into the other player's; the user keeps it. */
        HERO_COPIED,
        /** A hero the user threw back. */
        HERO_REMOVED,
        HANDS_SWAPPED,
        HAND_SEEN,
        PICKS_FIRST,
        GAME_WIPED,
        ROLE_CHANGED,
        HEAD_START,
        GUARD,
        CARD_UNDONE,
        CARD_RECHARGED,
        TITLE_CHALLENGED,
        /** A rule for this game inside the game itself: the user must take this (detail: a battle spell). */
        MUST_TAKE,
        /** The user can't take this in this game (detail). */
        CANT_TAKE,
        /** The user's first buy in this game is this, kept to the end (detail: an item). */
        MUST_BUY,
        /** If the user wins this game it counts as two (matchId: the game, once it's saved; amount 1: it did). */
        COUNTS_TWICE,
        /** A rule on the round, counted in kills (owner 2026-12-30): the user starts it with one kill. */
        KILL_UP,
        /** A rule on the round: it ends at the first kill, whoever makes it. */
        FIRST_KILL;

        public String value() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    /** One change. userId: whose hand, match or card it changed (null: both players'). */
    public record Effect(Kind kind, Long userId, Long heroId, String role, Long matchId, Long cardId, Integer amount, String detail) {
    }

    private final List<Effect> list = new ArrayList<>();

    /** Something done to the user's game: their hand seen, made to pick first, a Ward raised. */
    public void to(Kind kind, Long userId) {
        list.add(new Effect(kind, userId, null, null, null, null, null, null));
    }

    /** A rule for the user's game inside the game itself (MUST_TAKE, CANT_TAKE, MUST_BUY): what it's about. */
    public void rule(Kind kind, Long userId, String what) {
        list.add(new Effect(kind, userId, null, null, null, null, null, what));
    }

    public void hero(Kind kind, Long userId, Long heroId) {
        list.add(new Effect(kind, userId, heroId, null, null, null, null, null));
    }

    public void role(String role) {
        list.add(new Effect(Kind.ROLE_CHANGED, null, null, role, null, null, null, null));
    }

    public void match(Kind kind, Long matchId) {
        list.add(new Effect(kind, null, null, null, matchId, null, null, null));
    }

    public void card(Kind kind, Long userId, Long cardId) {
        list.add(new Effect(kind, userId, null, null, null, cardId, null, null));
    }

    public void amount(Kind kind, Long userId, int amount) {
        list.add(new Effect(kind, userId, null, null, null, null, amount, null));
    }

    public List<Effect> all() {
        return List.copyOf(list);
    }
}
