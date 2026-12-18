package com.abdaalrana.arena.games.mlbb.cards;

/**
 * A card whose effect depends on how the games of a tournament match end (Redo, Last Stand). Asked whenever
 * a game of a tournament match is saved, changed or removed, before the bracket is brought up to date, in
 * the order the rules are given (@Order): Redo first, since it decides which games count.
 */
public interface MatchRule {

    /** saving: a game of this match being saved right now, not linked to it yet; null otherwise. */
    void settle(Long leagueId, Long seriesId, Long saving, Long actorId);
}
