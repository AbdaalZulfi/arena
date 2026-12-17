package com.abdaalrana.arena.cards.power;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

/**
 * Every card's power, by game and key: a game module's own first, then the ones for every game. A key
 * with two powers for the same game stops the server at start.
 */
@Component
public class CardPowers {

    private final Map<String, CardPower> byId = new HashMap<>();

    public CardPowers(List<CardPower> powers) {
        for (CardPower p : powers) {
            CardPower before = byId.put(id(p.gameId(), p.key()), p);
            if (before != null) throw new IllegalStateException("Two powers for card " + p.key() + ": " + before.getClass() + ", " + p.getClass());
        }
    }

    /** The power of a card of this game, if it has one. */
    public Optional<CardPower> find(String gameId, String key) {
        CardPower own = byId.get(id(gameId, key));
        return Optional.ofNullable(own != null ? own : byId.get(id(null, key)));
    }

    /** The power of a card in the deck: every card has one (CardPowersTest), so a missing one is a bug. */
    public CardPower of(String gameId, String key) {
        return find(gameId, key).orElseThrow(() -> new IllegalStateException("Card " + key + " has no power"));
    }

    public Collection<CardPower> all() {
        return byId.values();
    }

    private static String id(String gameId, String key) {
        return (gameId == null ? "" : gameId) + ":" + key;
    }
}
