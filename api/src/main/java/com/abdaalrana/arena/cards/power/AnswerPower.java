package com.abdaalrana.arena.cards.power;

/**
 * A card played only as an answer to a card that waits for you, before it acts: one played on you (Freeze,
 * Mirror), or one your opponent played on themselves (Switcheroo, Deny, Leech).
 */
public interface AnswerPower extends CardPower {

    @Override
    default Timing timing() {
        return Timing.ANSWER;
    }

    /** It can answer this card. */
    boolean answers(GamePower incoming);

    /**
     * What it answers, while that card waits for you. ON_YOU: a card played on you (Freeze, Mirror).
     * THEIR_OWN: a card your opponent played on themselves (owner 2026-12-18: Switcheroo, Deny, Leech).
     */
    default On on() {
        return On.ON_YOU;
    }

    /** It stops the card it answers, which then never acts. Leech doesn't: the card goes through for them. */
    default boolean undoes() {
        return true;
    }

    /** Why it can't answer this very card now (it would do nothing for you); null when it can. */
    default String whyNotThis(GameContext g, GamePower incoming) {
        return null;
    }

    enum On {
        ON_YOU, THEIR_OWN
    }

    /** Why it can't be played now, beyond the rules every card has; null when it can. */
    default String whyNot(GameContext g) {
        return null;
    }

    /**
     * Answers it. The card it answers has been stopped already (or, for an answer that doesn't stop it, has
     * acted); g is the game from the answering side.
     * Returns the line for the feed and, if it put a card's effect in play (Mirror), that card's key.
     */
    Answer answer(GameContext g, Incoming incoming);

    /** The card it answers: its power, its name and who played it. */
    record Incoming(GamePower power, String cardName, Long byUserId) {
    }

    record Answer(String summary, String effect) {
    }
}
