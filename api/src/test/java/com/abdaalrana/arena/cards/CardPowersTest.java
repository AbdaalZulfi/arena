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
     * An answer is for one kind of card: Freeze and Mirror for a card played on you, never one your opponent
     * played on themselves; Switcheroo, Deny and Leech the other way round, and only a card that says it
     * can be answered after it acted.
     */
    @Test
    void anAnswerIsForACardPlayedOnYouOrForOneTheyPlayedOnThemselves() {
        for (CardPower p : powers.all()) {
            if (!(p instanceof GamePower g)) continue;
            boolean onYou = g.target() == GamePower.Target.OPPONENT;
            for (CardPower a : powers.all()) {
                if (!(a instanceof AnswerPower answer)) continue;
                boolean forOnYou = answer.on() == AnswerPower.On.ON_YOU;
                if (forOnYou != onYou || (!onYou && !g.answerableAfter())) {
                    assertThat(answer.answers(g)).as(a.key() + " answers " + g.key()).isFalse();
                }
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
