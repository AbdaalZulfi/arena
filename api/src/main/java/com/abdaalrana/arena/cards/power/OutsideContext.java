package com.abdaalrana.arena.cards.power;

/** A card used outside a game: the league, who uses it, their name, and what it changed (effects). */
public record OutsideContext(Long leagueId, Long userId, String me, Effects effects) {

    public OutsideContext(Long leagueId, Long userId, String me) {
        this(leagueId, userId, me, new Effects());
    }
}
