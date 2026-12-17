package com.abdaalrana.arena.cards.power;

/** A card used outside a game: the league, who uses it and their name. */
public record OutsideContext(Long leagueId, Long userId, String me) {
}
