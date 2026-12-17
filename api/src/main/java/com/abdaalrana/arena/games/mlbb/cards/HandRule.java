package com.abdaalrana.arena.games.mlbb.cards;

import java.util.List;
import java.util.function.Supplier;

/**
 * A card that keeps acting on the hands for the rest of its game (Peek, Taunt): what the player who
 * played it sees of their opponent, and whether they have to wait before they pick. TournamentHeroes asks
 * every card in effect this game; a new card like this only implements it.
 */
public interface HandRule {

    /** The card's key, as in the deck. */
    String key();

    /** Shows the player who played it what the card lets them see. */
    default void reveal(HandView view) {
    }

    /** Why the player who played it has to wait before they pick, or null. */
    default String whyWait(HandView view) {
        return null;
    }

    /** One player's look at their opponent this game, and what the cards in effect let them see. */
    final class HandView {

        private final Supplier<List<Long>> opponentHand;
        private final Long opponentPick;
        private List<Long> opponentHeroIds = List.of();
        private Long shownPick;
        private boolean waiting;

        public HandView(Supplier<List<Long>> opponentHand, Long opponentPick) {
            this.opponentHand = opponentHand;
            this.opponentPick = opponentPick;
        }

        /** The opponent's hero for this game, once picked (never shown unless a card shows it). */
        public Long opponentPick() {
            return opponentPick;
        }

        /** The opponent's hand, never which of it they picked. */
        public void showOpponentHand() {
            opponentHeroIds = opponentHand.get();
        }

        /** The opponent's hero once they've picked; until then, the player waits for it. */
        public void showOpponentPick() {
            shownPick = opponentPick;
            waiting = opponentPick == null;
        }

        public List<Long> opponentHeroIds() {
            return opponentHeroIds;
        }

        public Long shownPick() {
            return shownPick;
        }

        public boolean waiting() {
            return waiting;
        }
    }
}
