package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.List;

/** Where each hero's ranked win rate and counters come from (PLAN.md 10). */
public interface HeroStatsSource {

    /** The most heroes kept in one list. */
    int MAX_COUNTERS = 5;

    /** Another hero, by the game's own id, and how far the win rate moves in that matchup (a fraction, always positive). */
    record SourceCounter(String heroId, double edge) {
    }

    /**
     * One hero, by the game's own id: its win rate (a fraction), the heroes that do best against it and the
     * heroes it does best against, each best first.
     */
    record SourceStats(String externalId, double winRate, List<SourceCounter> counteredBy, List<SourceCounter> strongAgainst) {

        public SourceStats {
            counteredBy = counteredBy == null ? List.of() : List.copyOf(counteredBy);
            strongAgainst = strongAgainst == null ? List.of() : List.copyOf(strongAgainst);
        }
    }

    /** Every hero the source has numbers for. Throws when the source can't be read; never returns a partial list. */
    List<SourceStats> fetchStats();
}
