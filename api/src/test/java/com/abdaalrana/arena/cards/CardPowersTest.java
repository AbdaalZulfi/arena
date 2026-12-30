package com.abdaalrana.arena.cards;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.CardPower;
import com.abdaalrana.arena.cards.power.CardPowers;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.support.IntegrationTest;

/**
 * One class per card (owner decision 2026-12-18): every card in every game's deck has exactly one power,
 * and every power belongs to a card. A new card without its class, or a class without its row, fails here.
 */
class CardPowersTest extends IntegrationTest {

    @Autowired
    CardPowers powers;

    record DeckCard(String gameId, String key) {
    }

    private List<DeckCard> deck() {
        return sql.sql("select game_id, key from cards order by game_id, key")
                .query((rs, n) -> new DeckCard(rs.getString(1), rs.getString(2))).list();
    }

    @Test
    void everyCardInTheDeckHasAPower() {
        List<String> missing = new ArrayList<>();
        for (DeckCard c : deck()) if (powers.find(c.gameId(), c.key()).isEmpty()) missing.add(c.gameId() + ":" + c.key());
        assertThat(missing).as("cards without a power class").isEmpty();
    }

    @Test
    void everyPowerHasACardInItsGamesDeck() {
        List<DeckCard> deck = deck();
        List<String> orphans = new ArrayList<>();
        for (CardPower p : powers.all()) {
            boolean found = deck.stream().anyMatch(c -> c.key().equals(p.key()) && (p.gameId() == null || p.gameId().equals(c.gameId())));
            if (!found) orphans.add(p.getClass().getSimpleName());
        }
        assertThat(orphans).as("powers whose card isn't in any deck").isEmpty();
    }

    /**
     * An answer is for one kind of card: Freeze and Mirror for a card played on you, Switcheroo, Deny and
     * Leech for one your opponent played on themselves, and then only a card that says it can be answered.
     */
    @Test
    void anAnswerIsForOneGroupOfCardsOnly() {
        // Three groups, each with its own defences (owner 2026-12-30): a card played on you, one they played
        // on their own hand, one played on the game for both.
        for (CardPower a : powers.all()) {
            if (!(a instanceof AnswerPower answer)) continue;
            java.util.Set<String> groups = new java.util.HashSet<>();
            for (CardPower p : powers.all()) {
                if (!(p instanceof GamePower g) || !answer.answers(g)) continue;
                groups.add(g.target().name());
                if (g.target() == GamePower.Target.SELF) assertThat(g.answerable()).as(a.key() + " answers " + g.key()).isTrue();
            }
            assertThat(groups).as(a.key() + " answers one group").hasSize(1);
        }
    }

    @Test
    void aCardPlayedOnTheGameForBothIsStoppedOnlyByOverrule() {
        for (CardPower p : powers.all()) {
            if (!(p instanceof GamePower g) || g.target() != GamePower.Target.BOTH) continue;
            assertThat(g.mirrorable()).as(g.key() + " can't be bounced").isFalse();
            for (CardPower a : powers.all()) {
                if (a instanceof AnswerPower answer) assertThat(answer.answers(g)).as(a.key() + " answers " + g.key()).isEqualTo(a.key().equals("overrule"));
            }
        }
    }

    @Test
    void theDeckSaysHowEachCardIsPlayed() {
        var deck = read(get("/v1/leagues/" + newLeague().id() + "/cards", null));
        deck.forEach(c -> {
            String timing = c.get("play").get("timing").asString();
            assertThat(timing).isIn("game", "answer", "outside");
            // No odds any more: a title's champion always gets its card.
            assertThat(c.has("oneIn")).isFalse();
            if (timing.equals("outside")) assertThat(c.get("play").get("prompt").asString()).isNotBlank();
        });
        assertThat(deck.findValues("key").stream().map(k -> k.asString())).contains("challenge");
        deck.forEach(c -> {
            if (c.get("key").asString().equals("challenge")) {
                assertThat(c.get("rarity").asString()).isEqualTo("ghost");
            }
        });
    }
}
