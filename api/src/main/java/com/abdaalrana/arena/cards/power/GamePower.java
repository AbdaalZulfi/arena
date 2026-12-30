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
     * Who the card is played on, which decides what can stop it (owner 2026-12-30: three groups, each with
     * its own defences). OPPONENT: it's played on them. It lands on their screen with a push, a Ward of
     * theirs stops it, and they can answer it before they pick (Freeze, Mirror). SELF: it's yours alone;
     * one that changes your hand can be answered (Deny, Switcheroo, Leech). BOTH: it's played on the game or
     * the match for both of you, a double-edged card (a role either may be better at, a round that counts
     * double); it waits for their answer too, and only Overrule stops it: no Ward, no Freeze, no Mirror.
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

    /**
     * What it chooses is declared as the card is played, and shown to the other player while it waits
     * (owner 2026-12-30: "I declare a card ... then we wait for the opponent to respond"): a role or one of
     * its options. A card that points at their hand is chosen after it has landed, as before.
     */
    default boolean declares() {
        return choose() == Choose.ROLE || choose() == Choose.OPTION;
    }

    /** What it chooses comes with the play: what it declares, or a hero of your own hand (never shown to the other player). */
    default boolean chosenAsPlayed() {
        return declares() || choose() == Choose.OWN_HERO;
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
        SELF, OPPONENT, BOTH
    }

    /**
     * NOTHING; THEIR_HERO: one of the opponent's face-down heroes (GameContext.position); ROLE: a role;
     * OPTION: one of the card's own options (GameContext.option); OWN_HERO: a hero of your own hand
     * (GameContext.heroId).
     */
    enum Choose {
        NOTHING, THEIR_HERO, ROLE, OPTION, OWN_HERO
    }
}
