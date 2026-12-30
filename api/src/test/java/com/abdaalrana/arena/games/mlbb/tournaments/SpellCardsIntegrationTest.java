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

    /** p plays the card with what it declares (a battle spell), or with nothing. */
    private MvcTestResult play(Game g, Player p, String key, String spell) {
        return postJson(me(g) + "/series/" + g.id() + "/cards/" + key + "/play", spell == null ? Map.of() : Map.of("option", spell), p.token());
    }

    /** p declares the spell as the card is played; it waits for the other player, who sees the spell. Its play id. */
    private long declared(Game g, Player p, String key, String spell) {
        MvcTestResult r = play(g, p, key, spell);
        assertThat(r).hasStatusOk();
        JsonNode sent = read(r);
        assertThat(sent.get("state").asString()).isEqualTo("pending");
        assertThat(cards(g, g.other(p)).get("incoming").get("declared").asString()).isEqualTo(spell);
        return sent.get("playId").asLong();
    }

    /** Declares it and the other player lets it through: the line everyone reads. */
    private String played(Game g, Player p, String key, String spell) {
        MvcTestResult let = postJson(me(g) + "/card-plays/" + declared(g, p, key, spell) + "/let-go", Map.of(), g.other(p).token());
        assertThat(let).hasStatusOk();
        JsonNode r = read(let);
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

        // The spell is declared as the card is played (owner 2026-12-30), and only a battle spell can be.
        assertError(play(g, g.p1(), "spellban", null), 400, "DECLARE_FIRST");
        assertError(play(g, g.p1(), "spellban", "Fireball"), 400, "VALIDATION");
        long playId = declared(g, g.p1(), "spellban", "Flicker");
        // Nothing is banned while it waits for their answer.
        assertThat(rules(g, g.p2())).isEmpty();
        MvcTestResult done = postJson(me(g) + "/card-plays/" + playId + "/let-go", Map.of(), g.p2().token());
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
    void aMirroredSpellCardComesBackAsItWasDeclared() {
        Game g = live();
        give(g, g.p1(), "edict");
        give(g, g.p2(), "mirror");
        long edict = declared(g, g.p1(), "edict", "Sprint");
        MvcTestResult bounced = postJson(me(g) + "/card-plays/" + edict + "/respond", Map.of("key", "mirror"), g.p2().token());
        assertThat(bounced).hasStatusOk();

        // Bounced back as declared (owner 2026-12-30: you name a spell for them, they Mirror it, you take it):
        // nobody is asked again, and whoever mirrored it can lock in their hero.
        JsonNode mirror = read(bounced);
        assertThat(mirror.get("state").asString()).isEqualTo("applied");
        assertThat(mirror.get("choiceCardId").isNull()).isTrue();
        assertThat(rules(g, g.p1())).containsExactly(g.p1().userId() + " must_take Sprint");
        assertThat(rules(g, g.p2())).containsExactly(g.p1().userId() + " must_take Sprint");
        JsonNode hand = read(get("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand", g.p2().token()));
        assertThat(postJson("/v1/mlbb/leagues/" + g.league().id() + "/series/" + g.id() + "/hand/pick",
                Map.of("heroId", hand.get("heroIds").get(0).asLong()), g.p2().token())).hasStatusOk();
    }

    @Test
    void twinSpellIsForBothSoOnlyOverruleStopsIt() {
        Game g = live();
        give(g, g.p1(), "twinspell");
        give(g, g.p2(), "freeze");
        give(g, g.p2(), "mirror");
        give(g, g.p2(), "overrule");
        long twin = declared(g, g.p1(), "twinspell", "Flicker");
        // Of their three defences only Overrule answers a card played on the game for both.
        List<String> can = new ArrayList<>();
        cards(g, g.p2()).get("incoming").get("answerable").forEach(n -> can.add(n.asString()));
        assertThat(can).containsExactly("overrule");
        assertError(postJson(me(g) + "/card-plays/" + twin + "/respond", Map.of("key", "freeze"), g.p2().token()), 409, "CANT_ANSWER");
        MvcTestResult over = postJson(me(g) + "/card-plays/" + twin + "/respond", Map.of("key", "overrule"), g.p2().token());
        assertThat(over).hasStatusOk();
        assertThat(read(over).get("summary").asString()).contains("overruled");
        assertThat(rules(g, g.p1())).isEmpty();
    }

    @Test
    void aSpellCardLeftWaitingFromBeforeStillAsksForItsSpell() {
        Game g = live();
        give(g, g.p1(), "edict");
        give(g, g.p2(), "mirror");
        // A play left waiting from before the spell came with the card has nothing declared.
        MvcTestResult r = postJson(me(g) + "/series/" + g.id() + "/cards/edict/play", Map.of("option", "Sprint"), g.p1().token());
        assertThat(r).hasStatusOk();
        JsonNode edict = read(r);
        sql.sql("update card_plays set request = null where id = :p").param("p", edict.get("playId").asLong()).update();
        MvcTestResult bounced = postJson(me(g) + "/card-plays/" + edict.get("playId").asLong() + "/respond", Map.of("key", "mirror"), g.p2().token());
        assertThat(bounced).hasStatusOk();
        // Whoever mirrored it names the spell, as they did then.
        assertThat(read(bounced).get("state").asString()).isEqualTo("choosing");
        MvcTestResult named = postJson(me(g) + "/card-plays/" + read(bounced).get("playId").asLong() + "/choose", Map.of("option", "Flicker"), g.p2().token());
        assertThat(named).hasStatusOk();
        assertThat(rules(g, g.p1())).containsExactly(g.p1().userId() + " must_take Flicker");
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
