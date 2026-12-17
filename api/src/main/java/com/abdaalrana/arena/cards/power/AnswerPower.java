package com.abdaalrana.arena.cards.power;

/** A card played only as an answer to a card just played on you, before you pick (Freeze, Mirror). */
public interface AnswerPower extends CardPower {

    @Override
    default Timing timing() {
        return Timing.ANSWER;
    }

    /** It can answer this card. */
    boolean answers(GamePower incoming);

    /** Why it can't be played now, beyond the rules every card has; null when it can. */
    default String whyNot(GameContext g) {
        return null;
    }

    /**
     * Answers it. The card it answers has been undone already; g is the game from the answering side.
     * Returns the line for the feed and, if it put a card's effect in play (Mirror), that card's key.
     */
    Answer answer(GameContext g, Incoming incoming);

    /** The card it answers: its power, its name and who played it. */
    record Incoming(GamePower power, String cardName, Long byUserId) {
    }

    record Answer(String summary, String effect) {
    }
}
