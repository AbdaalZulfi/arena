package com.abdaalrana.arena.cards.power;

import java.util.List;

/** A card that's used, not played on a game (Unbroken, Challenge): you choose one of its choices. */
public interface OutsidePower extends CardPower {

    @Override
    default Timing timing() {
        return Timing.OUTSIDE;
    }

    /**
     * It's used from your cards in a match, and only there (owner 2026-12-19: Unbroken is for when you're
     * in a tournament: bring a stopped card back and play it in the same match). It isn't your card for
     * that game. false: from My power cards, outside a match (Challenge).
     */
    default boolean inMatch() {
        return false;
    }

    /** The question its choices answer ("Challenge whom?"). */
    String prompt();

    /** Why nobody could use it now, beyond the rules every card has (you hold it, its cooldown); null when it can. */
    default String whyNot(OutsideContext o) {
        return null;
    }

    List<Choice> choices(OutsideContext o);

    /** Uses it on the choice. Throws an ApiException when the choice isn't one. */
    Used use(OutsideContext o, Long choiceId);

    /**
     * One choice. label: what it is; action: the button that uses it ("Challenge Arsalan"); userId:
     * whose face goes with it; cardKey: the card shown with it.
     */
    record Choice(Long id, String label, String action, Long userId, String cardKey) {
    }

    /**
     * What it did. summary: the line in the feed; message: what you're told; where it was played, if
     * anywhere (a tournament and its match); on whom, or on which card.
     */
    record Used(String summary, String message, Long tournamentId, Long seriesId, Long targetUserId, Long targetCardId) {
    }
}
