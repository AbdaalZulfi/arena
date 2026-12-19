package com.abdaalrana.arena.games.mlbb.tournaments;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

/**
 * The battle spell cards (owner 2026-12-18): Spell Ban, Edict and Twin Spell put a rule on this game
 * inside Mobile Legends itself, shown to both players; the newest card wins.
 */
class SpellCardsIntegrationTest extends IntegrationTest {

    private record Game(League league, long tournamentId, long id, Player p1, Player p2) {

        Player other(Player p) {
            return p == p1 ? p2 : p1;
        }
    }

    private Game live() {
        League league = newLeague();
        long t = announceTournament(league, "round_robin");
        for (Player p : List.of(league.a(), league.b(), league.c())) {
            assertThat(postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/join", Map.of(), p.token())).hasStatusOk();
        }
        MvcTestResult started = postJson("/v1/leagues/" + league.id() + "/tournaments/" + t + "/start", Map.of(), league.adminToken());
        assertThat(started).hasStatusOk();
        JsonNode s = read(started).get("series").get(0);
        return new Game(league, t, s.get("id").asLong(), player(league, s.get("player1Id").asLong()), player(league, s.get("player2Id").asLong()));
    }

    private static Player player(League league, long id) {
        for (Player p : List.of(league.a(), league.b(), league.c())) if (p.userId() == id) return p;
        throw new IllegalArgumentException();
    }

    private void give(Game g, Player p, String key) {
        sql.sql("""
                insert into card_holds (league_id, card_id, user_id, since)
                select :l, id, :u, :at from cards where key = :k""")
                .param("l", g.league().id()).param("u", p.userId()).param("k", key).param("at", Timestamp.from(clock.instant())).update();
    }

    private String me(Game g) {
        return "/v1/me/leagues/" + g.league().id();
    }

    private JsonNode cards(Game g, Player p) {
        MvcTestResult r = get(me(g) + "/series/" + g.id() + "/cards", p.token());
        assertThat(r).hasStatusOk();
        return read(r);
    }

    /** The rules on this game as p sees them: "user kind what". */
    private List<String> rules(Game g, Player p) {
        List<String> out = new ArrayList<>();
        cards(g, p).get("rules").forEach(r -> out.add(r.get("userId").asLong() + " " + r.get("kind").asString() + " " + r.get("what").asString()));
        return out;
    }

    /** p plays the card on the other player, who lets it go; it now asks p for its spell. */
    private long through(Game g, Player p, String key) {
        MvcTestResult r = postJson(me(g) + "/series/" + g.id() + "/cards/" + key + "/play", Map.of(), p.token());
        assertThat(r).hasStatusOk();
        JsonNode sent = read(r);
        assertThat(sent.get("state").asString()).isEqualTo("pending");
        long playId = sent.get("playId").asLong();
        MvcTestResult let = postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.other(p).token());
        assertThat(let).hasStatusOk();
        assertThat(read(let).get("state").asString()).isEqualTo("choosing");
        return playId;
    }

    private MvcTestResult choose(Game g, long playId, Player p, String spell) {
        return postJson(me(g) + "/card-plays/" + playId + "/choose", Map.of("option", spell), p.token());
    }

    /** Plays it, lets it through and names the spell: the line everyone reads. */
    private String played(Game g, Player p, String key, String spell) {
        MvcTestResult done = choose(g, through(g, p, key), p, spell);
        assertThat(done).hasStatusOk();
        JsonNode r = read(done);
        assertThat(r.get("state").asString()).isEqualTo("applied");
        return r.get("summary").asString();
    }

    @Test
    void spellBanBansASpellForYourOpponentThisGame() {
        Game g = live();
        give(g, g.p1(), "spellban");
        assertThat(cards(g, g.p1()).get("mine").get(0).get("key").asString()).isEqualTo("spellban");
        // The deck says what the card chooses from: the twelve battle spells.
        for (JsonNode c : read(get("/v1/leagues/" + g.league().id() + "/cards", null))) {
            if (c.get("key").asString().equals("spellban")) assertThat(c.get("play").get("options")).hasSize(12);
        }
        assertThat(rules(g, g.p1())).isEmpty();

        long playId = through(g, g.p1(), "spellban");
        // Nothing is banned until the spell is named; and only a battle spell can be.
        assertThat(rules(g, g.p2())).isEmpty();
        assertError(choose(g, playId, g.p1(), "Fireball"), 400, "VALIDATION");
        MvcTestResult done = choose(g, playId, g.p1(), "Flicker");
        assertThat(done).hasStatusOk();
        assertThat(read(done).get("summary").asString()).contains("banned Flicker for");

        String rule = g.p2().userId() + " cant_take Flicker";
        assertThat(rules(g, g.p1())).containsExactly(rule);
        assertThat(rules(g, g.p2())).containsExactly(rule);
    }

    @Test
    void edictChoosesTheirSpellAndANewerTwinSpellReplacesIt() {
        Game g = live();
        give(g, g.p1(), "edict");
        give(g, g.p2(), "twinspell");
        assertThat(played(g, g.p1(), "edict", "Retribution")).contains("takes Retribution this game");
        assertThat(rules(g, g.p2())).containsExactly(g.p2().userId() + " must_take Retribution");

        // The newest card wins: Twin Spell is the answer to an Edict that's already through.
        assertThat(played(g, g.p2(), "twinspell", "Flicker")).contains("both take Flicker");
        assertThat(rules(g, g.p1())).containsExactlyInAnyOrder(g.p1().userId() + " must_take Flicker", g.p2().userId() + " must_take Flicker");
    }

    @Test
    void aBanOnTheSpellYouMustTakeFreesYouFromTakingIt() {
        Game g = live();
        give(g, g.p1(), "twinspell");
        give(g, g.p2(), "spellban");
        played(g, g.p1(), "twinspell", "Execute");
        played(g, g.p2(), "spellban", "Execute");
        assertThat(rules(g, g.p1())).containsExactlyInAnyOrder(g.p2().userId() + " must_take Execute", g.p1().userId() + " cant_take Execute");
    }

    @Test
    void whoeverMirrorsASpellCardNamesTheSpell() {
        Game g = live();
        give(g, g.p1(), "edict");
        give(g, g.p2(), "mirror");
        MvcTestResult r = postJson(me(g) + "/series/" + g.id() + "/cards/edict/play", Map.of(), g.p1().token());
        assertThat(r).hasStatusOk();
        JsonNode edict = read(r);
        MvcTestResult bounced = postJson(me(g) + "/card-plays/" + edict.get("playId").asLong() + "/respond", Map.of("key", "mirror"), g.p2().token());
        assertThat(bounced).hasStatusOk();

        // Bounced back, and nothing is ruled yet: whoever mirrored it is asked for the spell (owner 2026-12-19:
        // "if somebody is mirroring it, Rauf has to select"), as if the Edict were their own.
        JsonNode mirror = read(bounced);
        long mirrorId = mirror.get("playId").asLong();
        assertThat(mirror.get("state").asString()).isEqualTo("choosing");
        assertThat(mirror.get("choiceCardId").asLong()).isEqualTo(edict.get("cardId").asLong());
        assertThat(rules(g, g.p2())).isEmpty();
        JsonNode mine = cards(g, g.p2()).get("myPlay");
        assertThat(mine.get("state").asString()).isEqualTo("choosing");
        assertThat(mine.get("choiceCardId").asLong()).isEqualTo(edict.get("cardId").asLong());
        // They can't lock in a hero before they've named it.
        JsonNode hand = read(get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand", g.p2().token()));
        MvcTestResult early = postJson("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand/pick",
                Map.of("heroId", hand.get("heroIds").get(0).asLong()), g.p2().token());
        assertThat(early).hasStatus(409).bodyJson().extractingPath("$.error.message").isEqualTo("Choose for your Edict first.");

        // Not the player whose card it was, and not something that isn't a spell.
        assertThat(choose(g, mirrorId, g.p1(), "Sprint")).hasStatus(409);
        assertThat(choose(g, mirrorId, g.p2(), "Tea")).hasStatus(400);
        MvcTestResult named = choose(g, mirrorId, g.p2(), "Sprint");
        assertThat(named).hasStatusOk();
        assertThat(read(named).get("state").asString()).isEqualTo("applied");
        assertThat(read(named).get("summary").asString()).contains("Sprint");
        assertThat(rules(g, g.p1())).containsExactly(g.p1().userId() + " must_take Sprint");
        assertThat(cards(g, g.p2()).get("myPlay").get("choiceCardId").isNull()).isTrue();
    }

    @Test
    void aSpellRuleIsForItsGameOnly() {
        Game g = live();
        give(g, g.p1(), "spellban");
        played(g, g.p1(), "spellban", "Purify");
        assertThat(rules(g, g.p1())).hasSize(1);

        // The game is played and saved: the next game of the match starts with no rule.
        sql.sql("update tournament_series set wins_needed = 2 where id = :s").param("s", g.id()).update();
        JsonNode h1 = read(get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand", g.p1().token()));
        JsonNode h2 = read(get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand", g.p2().token()));
        long hero1 = h1.get("heroIds").get(0).asLong();
        long hero2 = h2.get("heroIds").get(0).asLong();
        String pick = "/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand/pick";
        assertThat(postJson(pick, Map.of("heroId", hero1), g.p1().token())).hasStatusOk();
        assertThat(postJson(pick, Map.of("heroId", hero2), g.p2().token())).hasStatusOk();
        Map<String, Object> body = new HashMap<>();
        body.put("role", h1.get("role").asString());
        body.put("player1Id", g.p1().userId());
        body.put("player2Id", g.p2().userId());
        body.put("character1Id", hero1);
        body.put("character2Id", hero2);
        body.put("winnerId", g.p1().userId());
        body.put("score1", 3);
        body.put("score2", 1);
        body.put("seriesId", g.id());
        assertThat(saveMatch(g.league(), body, g.league().adminToken(), UUID.randomUUID())).hasStatus(201);
        assertThat(cards(g, g.p1()).get("game").asInt()).isEqualTo(2);
        assertThat(rules(g, g.p1())).isEmpty();
    }
}
