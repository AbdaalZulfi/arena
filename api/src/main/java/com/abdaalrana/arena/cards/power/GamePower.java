package com.abdaalrana.arena.cards.power;

import java.util.List;

/**
 * A card played in a tournament game, until both heroes are in.
 */
public interface GamePower extends CardPower {

    @Override
    default Timing timing() {
        return Timing.GAME;
    }

    /**
     * OPPONENT: it's played on them. It lands on their screen with a push, a Ward of theirs stops it, and
     * they can answer it before they pick. SELF: it's yours alone.
     */
    default Target target() {
        return Target.SELF;
    }

    /** Mirror can bounce it back at whoever played it (cards that change the game for both can't be). */
    default boolean mirrorable() {
        return false;
    }

    /**
     * Played on yourself, the other player can answer it (Deny, Switcheroo, Leech), so it waits for their
     * answer before it acts, as a card played on them does. For a card that only changes your own hand:
     * what it does, it can do for the other player instead.
     */
    default boolean answerable() {
        return false;
    }

    /** What you choose when you play it. */
    default Choose choose() {
        return Choose.NOTHING;
    }

    /** What Choose.OPTION chooses from, by name (MLBB: the battle spells). The same for every game. */
    default List<String> options() {
        return List.of();
    }

    /** It stops the next card your opponent plays on you this game (Ward). */
    default boolean guards() {
        return false;
    }

    /** Why it can't be played now, beyond the rules every card has; null when it can. */
    default String whyNot(GameContext g) {
        return null;
    }

    /**
     * Throws an ApiException when what was chosen with it is wrong. Asked when it's played: a card on the
     * other player then waits for their answer, and only acts later.
     */
    default void check(GameContext g) {
    }

    /**
     * Does it. Returns one plain line for both players and the feed ("Abdaal took a hero from Rauf's
     * hand."), never which hero a blind card took. Throws an ApiException when the choice is wrong.
     */
    String apply(GameContext g);

    /** The game the play counts for (one card a game); Redo's is the game it wipes. */
    default int countsFor(GameContext g) {
        return g.game();
    }

    enum Target {
        SELF, OPPONENT
    }

    /**
     * NOTHING; THEIR_HERO: one of the opponent's face-down heroes (GameContext.position); ROLE: a role;
     * OPTION: one of the card's own options (GameContext.option).
     */
    enum Choose {
        NOTHING, THEIR_HERO, ROLE, OPTION
    }
}
