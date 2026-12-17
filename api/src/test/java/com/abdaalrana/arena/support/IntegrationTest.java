package com.abdaalrana.arena.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.seed.SeedService;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;
import com.abdaalrana.arena.users.UserRole;

/**
 * Full app on a real Postgres and a real port (SSE tests stream over HTTP). Tests share one database,
 * so each creates its own uniquely named users and, for writes, its own league (see newLeague()).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "arena.jwt.secret=" + IntegrationTest.JWT_SECRET,
        "arena.bootstrap-admin.username=" + IntegrationTest.BOOTSTRAP_ADMIN,
        "arena.bootstrap-admin.password=" + IntegrationTest.BOOTSTRAP_PASSWORD,
        "arena.bootstrap-admin.person=Abdaal",
        "arena.public-url=https://arena.test",
        "arena.upload-dir=target/test-uploads",
        // Every test signs in from 127.0.0.1; the per-IP limit has its own unit test.
        "arena.rate-limits.login-attempts-per-ip=100000",
        "arena.reminders.enabled=false",
        "arena.seasons.auto-close=false",
        // Jobs are only run by the tests that are about them (JobsIntegrationTest).
        "jobrunr.background-job-server.enabled=false",
        // Pushes are recorded (RecordingPushSender) and sent on the test's own thread.
        "arena.push.async=false"})
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
public abstract class IntegrationTest {

    /** Base64 of 32+ bytes. Test only. */
    public static final String JWT_SECRET = "dGVzdC1vbmx5LWp3dC1zZWNyZXQtMzItYnl0ZXMtbG9uZyE=";
    public static final String BOOTSTRAP_ADMIN = "admin";
    public static final String BOOTSTRAP_PASSWORD = "bootstrap-pass-123";
    public static final String PASSWORD = "correct-horse-battery";

    private static int counter;

    @Autowired
    protected MockMvcTester mvc;

    @Autowired
    protected org.springframework.jdbc.core.simple.JdbcClient sql;

    @Autowired
    protected JsonMapper json;

    @Autowired
    protected UserRepository users;

    @Autowired
    protected PasswordEncoder encoder;

    @Autowired
    protected MutableClock clock;

    @Autowired
    protected ScriptedRandom random;

    @Autowired
    protected RecordingPushSender pushes;

    @Autowired
    protected SeedService seed;

    @Autowired
    protected CharacterRepository characters;

    @LocalServerPort
    protected int port;

    @AfterEach
    void resetClock() {
        clock.reset();
        random.reset();
    }

    protected static synchronized String unique(String prefix) {
        return prefix + (++counter) + Long.toString(System.nanoTime() % 100000, 36);
    }

    /** A ready-to-use account (password already changed) with its own new person. */
    protected UserAccount createUser(UserRole role) {
        return createUser(role, false);
    }

    protected UserAccount createUser(UserRole role, boolean mustChange) {
        String username = unique(role == UserRole.ADMIN ? "adm" : "ply");
        UserAccount user = new UserAccount(unique("Player "), username, encoder.encode(PASSWORD), role);
        user.setMustChangePassword(mustChange);
        return users.save(user);
    }

    /** A player without a login (appears in matches, can't sign in). */
    protected UserAccount createPlayerWithoutLogin() {
        return users.save(new UserAccount(unique("Guest ")));
    }

    protected String body(Object value) {
        return json.writeValueAsString(value);
    }

    protected MvcTestResult postJson(String uri, Object payload, String accessToken) {
        var req = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(body(payload));
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected MvcTestResult putJson(String uri, Object payload, String accessToken) {
        var req = mvc.put().uri(uri).contentType(MediaType.APPLICATION_JSON).content(body(payload));
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected MvcTestResult patchJson(String uri, Object payload, String accessToken) {
        var req = mvc.patch().uri(uri).contentType(MediaType.APPLICATION_JSON).content(body(payload));
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected MvcTestResult delete(String uri, String accessToken) {
        var req = mvc.delete().uri(uri);
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected MvcTestResult get(String uri, String accessToken) {
        var req = mvc.get().uri(uri);
        if (accessToken != null) req = req.header("Authorization", "Bearer " + accessToken);
        return req.exchange();
    }

    protected JsonNode read(MvcTestResult result) {
        try {
            return json.readTree(result.getResponse().getContentAsString());
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Signs in and returns the whole token response. */
    protected JsonNode login(String username, String password) {
        MvcTestResult result = postJson("/v1/auth/login", Map.of("username", username, "password", password), null);
        assertThat(result).hasStatusOk();
        return read(result);
    }

    protected String accessToken(UserAccount user) {
        return login(user.getUsername(), PASSWORD).get("accessToken").asString();
    }

    protected static void assertError(MvcTestResult result, int status, String code) {
        assertThat(result).hasStatus(status).bodyJson().extractingPath("$.error.code").isEqualTo(code);
    }

    // ------------------------------------------------------------------ league fixture

    /** A player in a test league: their user (the player and the login) and a signed-in token. */
    public record Player(UserAccount user, Long userId, String token) {
    }

    /** A fresh MLBB league with three players who each have a login, plus its admin. */
    public record League(Long id, Player a, Player b, Player c, String adminToken, Map<String, Long> heroes) {

        public long hero(String name) {
            return heroes.get(name);
        }
    }

    /**
     * Announces a tournament as the admin does (always a surprise, no deadline), then sets the format the
     * test needs: the draw itself has its own test. Returns its id.
     */
    protected long announceTournament(League league, String format) {
        MvcTestResult r = postJson("/v1/leagues/" + league.id() + "/tournaments", Map.of(), league.adminToken());
        assertThat(r).hasStatus(201);
        long id = read(r).get("id").asLong();
        if (format != null) {
            sql.sql("update tournaments set format = :f where id = :t").param("f", format).param("t", id).update();
        }
        return id;
    }

    protected League newLeague() {
        seed.run(); // heroes must exist
        String admin = accessToken(createUser(UserRole.ADMIN));
        MvcTestResult created = postJson("/v1/leagues", Map.of("gameId", "mlbb", "name", unique("League ")), admin);
        assertThat(created).hasStatus(201);
        Long leagueId = read(created).get("id").asLong();

        List<Player> players = new ArrayList<>();
        List<Map<String, Object>> members = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            UserAccount user = createUser(UserRole.PLAYER);
            members.add(Map.of("userId", user.getId(), "name", user.getName(), "sortOrder", i, "active", true));
            players.add(new Player(user, user.getId(), accessToken(user)));
        }
        assertThat(putJson("/v1/leagues/" + leagueId + "/members", members, admin)).hasStatusOk();

        Map<String, Long> heroes = new HashMap<>();
        characters.findByGameIdOrderByNameAsc("mlbb").forEach(c -> heroes.put(c.getName(), c.getId()));
        return new League(leagueId, players.get(0), players.get(1), players.get(2), admin, heroes);
    }

    /** A valid new-match body: a beats b, Fighter round, Brody vs Layla, 3-1. */
    protected Map<String, Object> matchBody(League league, Player p1, Player p2, Player winner) {
        Map<String, Object> body = new HashMap<>();
        body.put("role", "Fighter");
        body.put("player1Id", p1.userId());
        body.put("character1Id", league.hero("Brody"));
        body.put("player2Id", p2.userId());
        body.put("character2Id", league.hero("Layla"));
        body.put("winnerId", winner.userId());
        body.put("score1", 3);
        body.put("score2", 1);
        return body;
    }

    protected MvcTestResult saveMatch(League league, Map<String, Object> body, String token, UUID key) {
        return mvc.post().uri("/v1/mlbb/leagues/" + league.id() + "/matches")
                .contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", key.toString())
                .content(body(body))
                .exchange();
    }

    /** GET the MLBB bootstrap of a league as a guest. */
    protected JsonNode bootstrap(Long leagueId) {
        MvcTestResult r = get("/v1/mlbb/leagues/" + leagueId + "/bootstrap", null);
        assertThat(r).hasStatusOk();
        return read(r);
    }

    protected JsonNode saveOk(League league, Player by) {
        MvcTestResult r = saveMatch(league, matchBody(league, league.a(), league.b(), league.a()), by.token(), UUID.randomUUID());
        assertThat(r).hasStatus(201);
        return read(r);
    }
}
