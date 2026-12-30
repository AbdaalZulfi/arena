package com.abdaalrana.arena.cards.power;

/**
 * A card played only as an answer to a card that waits for you, before it acts: one played on you (Freeze,
 * Mirror), one your opponent played on their own hand (Switcheroo, Deny, Leech), or one played on the game
 * for both of you (Overrule). An answer is never answered itself (owner 2026-12-30: one attack, one
 * defence, and it's over).
 */
public interface AnswerPower extends CardPower {

    @Override
    default Timing timing() {
        return Timing.ANSWER;
    }

    /** It can answer this card. */
    boolean answers(GamePower incoming);

    /** It stops the card it answers, which then never acts. Leech doesn't: the card goes through for them. */
    default boolean undoes() {
        return true;
    }

    /** Why it can't answer this very card now (it would do nothing for you); null when it can. */
    default String whyNotThis(GameContext g, GamePower incoming) {
        return null;
    }

    /** Why it can't be played now, beyond the rules every card has; null when it can. */
    default String whyNot(GameContext g) {
        return null;
    }

    /**
     * Answers it. The card it answers has been stopped already (or, for an answer that doesn't stop it, has
     * acted); g is the game from the answering side.
     * Returns the line for the feed and, if it put a card's effect in play (Mirror), that card's key; asks:
     * that card hasn't acted yet, it first asks whoever answered for its choice, as it asks whoever plays it.
     */
    Answer answer(GameContext g, Incoming incoming);

    /**
     * The card it answers: its power, its name and who played it. What that card declared (a role, a
     * battle spell) is in the answerer's GameContext, so a card bounced back acts as it was declared.
     */
    record Incoming(GamePower power, String cardName, Long byUserId) {
    }

    record Answer(String summary, String effect, boolean asks) {

        public Answer(String summary, String effect) {
            this(summary, effect, false);
        }
    }
}
