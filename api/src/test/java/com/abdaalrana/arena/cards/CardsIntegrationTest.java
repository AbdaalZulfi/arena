package com.abdaalrana.arena.cards;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.abdaalrana.arena.support.IntegrationTest;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import com.abdaalrana.arena.users.UserAccount;

import tools.jackson.databind.JsonNode;

class CardsIntegrationTest extends IntegrationTest {

    @Autowired
    CardService cards;

    @Autowired
    CardPoolSync sync;

    private long cardId(String key) {
        return sql.sql("select id from cards where key = :k").param("k", key).query(Long.class).single();
    }

    private long titleOf(String key) {
        return sql.sql("select title_id from cards where key = :k").param("k", key).query(Long.class).single();
    }

    private List<Long> mine(League league, Player p) {
        List<Long> out = new ArrayList<>();
        for (JsonNode c : read(get("/v1/me/cards?leagueId=" + league.id(), p.token()))) out.add(c.get("cardId").asLong());
        return out;
    }

    private void hold(League league, Player p, long card) {
        sql.sql("insert into card_holds (league_id, card_id, user_id, since) values (:l, :c, :u, :at)")
                .param("l", league.id()).param("c", card).param("u", p.userId()).param("at", Timestamp.from(clock.instant())).update();
    }

/**
     * Announce a tournament for that card's title, enter b and c, start it and crown the champion. Returns
     * the tournament id.
     */
    private long playFor(League league, long card, long champion, List<Long> extraEntrants, Long promised) {
        long t = announceTournament(league, null);
        sql.sql("update tournaments set card_on_line = :p, title_id = (select title_id from cards where id = :c) where id = :t")
                .param("p", promised).param("c", card).param("t", t).update();
        String base = "/v1/leagues/" + league.id() + "/tournaments/" + t;
        for (Player p : new Player[] {league.b(), league.c()}) postJson(base + "/join", Map.of(), p.token());
        for (Long u : extraEntrants) {
            sql.sql("insert into tournament_entries (tournament_id, user_id, joined_at) values (:t, :u, :at) on conflict do nothing")
                    .param("t", t).param("u", u).param("at", Timestamp.from(clock.instant())).update();
        }
        assertThat(postJson(base + "/start", Map.of(), league.adminToken())).hasStatusOk();
        assertThat(postJson(base + "/crown", Map.of("championId", champion), league.adminToken())).hasStatusOk();
        return t;
    }

    private JsonNode packs(League league, Player p) {
        return read(get("/v1/me/leagues/" + league.id() + "/packs", p.token()));
    }

    private JsonNode scratch(League league, Player p, long pack) {
        MvcTestResult r = postJson("/v1/me/leagues/" + league.id() + "/packs/" + pack + "/open", Map.of(), p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    @Test
    void theDeckIsListedButNeverWhoHoldsWhat() {
        League league = newLeague();
        JsonNode deck = read(get("/v1/leagues/" + league.id() + "/cards", null));
        assertThat(deck.size()).isEqualTo(43);
        for (JsonNode c : deck) {
            assertThat(c.has("holderUserId")).isFalse();
            if (c.get("key").asString().equals("rampage")) {
                assertThat(c.get("title").asString()).isEqualTo("Maniac Monarch");
                // A card has no rarity of its own; the library shows the rare one.
                assertThat(c.get("rarity").asString()).isEqualTo("rare");
            }
        }
        // Your own cards: signed in only.
        assertThat(mine(league, league.b())).isEmpty();
        assertThat(get("/v1/me/cards?leagueId=" + league.id(), null)).hasStatus(401);
    }

    @Test
    void theChampionScratchesAPackForTheTitlesCard() {
        League league = newLeague();
        long steal = cardId("steal");
        long t = playFor(league, steal, league.b().userId(), List.of(), null);
        JsonNode mine = packs(league, league.b());
        assertThat(mine.size()).isEqualTo(1);
        JsonNode pack = mine.get(0);
        assertThat(pack.get("tournamentId").asLong()).isEqualTo(t);
        assertThat(pack.get("card").get("key").asString()).isEqualTo("steal");
        // Sealed: whether it's inside isn't said until it's scratched, and the card isn't theirs yet.
        assertThat(pack.get("won").isNull()).isTrue();
        assertThat(mine(league, league.b())).isEmpty();
        assertThat(packs(league, league.c()).size()).isZero();
        assertThat(pushes.to(league.b().userId())).extracting(m -> m.heading()).contains("You won a pack");

        JsonNode opened = scratch(league, league.b(), pack.get("id").asLong());
        assertThat(opened.get("won").asBoolean()).isTrue();
        assertThat(mine(league, league.b())).containsExactly(steal);
        // Scratching again changes nothing.
        assertThat(scratch(league, league.b(), pack.get("id").asLong()).get("won").asBoolean()).isTrue();
        assertThat(sql.sql("select count(*) from card_holds where league_id = :l").param("l", league.id()).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void theTitlesCardIsAlwaysInsideAndTakenFromWhoeverHoldsIt() {
        League league = newLeague();
        long steal = cardId("steal");
        // Nobody holds it: it's inside all the same (owner 2026-12-18: no odds, win the title and its card is yours).
        playFor(league, steal, league.b().userId(), List.of(), null);
        JsonNode first = scratch(league, league.b(), packs(league, league.b()).get(0).get("id").asLong());
        assertThat(first.get("won").asBoolean()).isTrue();
        assertThat(mine(league, league.b())).containsExactly(steal);

        sql.sql("update card_holds set until = now() where league_id = :l and until is null").param("l", league.id()).update();
        hold(league, league.c(), steal);
        pushes.clear();
        playFor(league, steal, league.b().userId(), List.of(), null);
        JsonNode pack = packs(league, league.b()).get(0);
        // c still has it until b scratches.
        assertThat(mine(league, league.c())).containsExactly(steal);
        assertThat(scratch(league, league.b(), pack.get("id").asLong()).get("won").asBoolean()).isTrue();
        assertThat(mine(league, league.c())).isEmpty();
        assertThat(mine(league, league.b())).containsExactly(steal);
        assertThat(pushes.to(league.c().userId())).extracting(m -> m.heading()).contains("Steal is gone");
    }

    /** What the pack was rolled, whatever the dice said. */
    private void rolled(League league, int level) {
        sql.sql("update card_packs set rarity = :r where league_id = :l and opened_at is null").param("r", level).param("l", league.id()).update();
    }

    private String rarityHeld(League league, Player p) {
        return read(get("/v1/me/cards?leagueId=" + league.id(), p.token())).get(0).get("rarity").asString();
    }

    @Test
    void aPackHoldsTheRareOrTheLegendaryAndATitlesNextChampionRollsTheirOwn() {
        League league = newLeague();
        long steal = cardId("steal");
        playFor(league, steal, league.b().userId(), List.of(), null);
        rolled(league, 4);
        JsonNode pack = packs(league, league.b()).get(0);
        // Sealed: not said yet.
        assertThat(pack.get("rarity").isNull()).isTrue();
        assertThat(scratch(league, league.b(), pack.get("id").asLong()).get("rarity").asString()).isEqualTo("legendary");
        assertThat(rarityHeld(league, league.b())).isEqualTo("legendary");

        // c takes the title: b's legendary isn't passed on.
        playFor(league, steal, league.c().userId(), List.of(), null);
        rolled(league, 2);
        assertThat(scratch(league, league.c(), packs(league, league.c()).get(0).get("id").asLong()).get("rarity").asString()).isEqualTo("rare");
        assertThat(mine(league, league.b())).isEmpty();
        assertThat(rarityHeld(league, league.c())).isEqualTo("rare");
    }

    @Test
    void aChampionWhoDefendsScratchesAgainAndKeepsTheBetterOne() {
        League league = newLeague();
        long steal = cardId("steal");
        // A card held since before rarities is the rare one.
        hold(league, league.b(), steal);
        assertThat(rarityHeld(league, league.b())).isEqualTo("rare");
        playFor(league, steal, league.b().userId(), List.of(), null);
        rolled(league, 4);
        assertThat(scratch(league, league.b(), packs(league, league.b()).get(0).get("id").asLong()).get("rarity").asString()).isEqualTo("legendary");
        assertThat(rarityHeld(league, league.b())).isEqualTo("legendary");

        playFor(league, steal, league.b().userId(), List.of(), null);
        rolled(league, 2);
        JsonNode again = scratch(league, league.b(), packs(league, league.b()).get(0).get("id").asLong());
        assertThat(again.get("rarity").asString()).isEqualTo("legendary");
        assertThat(rarityHeld(league, league.b())).isEqualTo("legendary");
        assertThat(mine(league, league.b())).containsExactly(steal);
    }

    @Test
    void aCardPutOnTheLineBeforePacksIsInsideItsPack() {
        League league = newLeague();
        long freeze = cardId("freeze");
        playFor(league, freeze, league.c().userId(), List.of(), freeze);
        assertThat(scratch(league, league.c(), packs(league, league.c()).get(0).get("id").asLong()).get("won").asBoolean()).isTrue();
    }

    @Test
    void onlyItsOwnerScratchesAPack() {
        League league = newLeague();
        playFor(league, cardId("steal"), league.b().userId(), List.of(), null);
        long pack = packs(league, league.b()).get(0).get("id").asLong();
        assertThat(postJson("/v1/me/leagues/" + league.id() + "/packs/" + pack + "/open", Map.of(), league.c().token())).hasStatus(403);
        assertThat(get("/v1/me/leagues/" + league.id() + "/packs", null)).hasStatus(401);
        assertThat(mine(league, league.c())).isEmpty();
    }

    @Test
    void aCardsHolderIsToldPrivatelyAndNeverDraggedIn() {
        League league = newLeague();
        // b holds every card: whichever title with a card comes up, b holds its card.
        for (long id : sql.sql("select id from cards").query(Long.class).list()) hold(league, league.b(), id);
        boolean hasCard = false;
        long t = 0;
        for (int i = 0; i < 40 && !hasCard; i++) {
            pushes.clear();
            t = announceTournament(league, null);
            hasCard = sql.sql("select exists (select 1 from cards c join tournaments x on x.title_id = c.title_id where x.id = :t)")
                    .param("t", t).query(Boolean.class).single();
            if (!hasCard) {
                assertThat(postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/cancel", Map.of(), league.adminToken())).hasStatusOk();
            }
        }
        assertThat(hasCard).as("a title with a card came up").isTrue();
        assertThat(pushes.to(league.b().userId())).extracting(m -> m.heading()).anyMatch(h -> h.startsWith("Your ") && h.endsWith(" is on the line"));
        assertThat(pushes.to(league.c().userId())).extracting(m -> m.heading()).noneMatch(h -> h.startsWith("Your "));
        assertThat(sql.sql("select count(*) from tournament_entries where tournament_id = :t and user_id = :u")
                .param("t", t).param("u", league.b().userId()).query(Integer.class).single()).isZero();
    }

    @Test
    void aChampionWithoutALoginPassesThePackToTheRunnerUp() {
        League league = newLeague();
        UserAccount noLogin = createPlayerWithoutLogin();
        sql.sql("insert into league_members (league_id, user_id, sort_order, active) values (:l, :u, 9, true)")
                .param("l", league.id()).param("u", noLogin.getId()).update();
        playFor(league, cardId("freeze"), noLogin.getId(), List.of(noLogin.getId()), null);
        Long owner = sql.sql("select user_id from card_packs where league_id = :l").param("l", league.id()).query(Long.class).single();
        assertThat(owner).isIn(league.b().userId(), league.c().userId());
    }

    @Test
    void theReleaseGrantGivesAHeldTitleItsCardOnlyOnce() {
        League league = newLeague();
        long rampage = cardId("rampage");
        Instant before = sql.sql("select created_at from cards where id = :c").param("c", rampage).query(Instant.class).single().minusSeconds(60);
        long won = announceTournament(league, null);
        sql.sql("insert into title_holds (league_id, title_id, user_id, tournament_id, since) values (:l, :t, :u, :w, :at)")
                .param("l", league.id()).param("t", titleOf("rampage")).param("u", league.b().userId()).param("w", won)
                .param("at", Timestamp.from(before)).update();
        sync.grantAtRelease("mlbb");
        assertThat(mine(league, league.b())).containsExactly(rampage);
        // A later sync gives nothing more, even once the card changed hands.
        sql.sql("update card_holds set until = :now where league_id = :l").param("now", Timestamp.from(clock.instant())).param("l", league.id()).update();
        sync.grantAtRelease("mlbb");
        assertThat(mine(league, league.b())).isEmpty();
    }
}
