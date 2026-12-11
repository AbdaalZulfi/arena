package com.abdaalrana.arena.accounts;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

/** Game tags (PLAN.md 11 step 5): the player or the admin sets them; nobody else ever sees them. */
class AccountsTest extends IntegrationTest {

    @Autowired
    private GameAccountRepository accounts;

    private static int next = 10_000_000;

    private static synchronized Map<String, Object> tag() {
        return Map.of("fields", Map.of("roleId", String.valueOf(next++), "zoneId", "2001"));
    }

    @Test
    void aPlayerSavesReadsChangesAndRemovesTheirOwnTag() {
        UserAccount rauf = createUser(UserRole.PLAYER);
        String token = accessToken(rauf);
        String path = "/v1/accounts/mlbb/" + rauf.getId();

        assertError(get(path, token), 404, "NOT_FOUND");
        var first = tag();
        MvcTestResult saved = putJson(path, first, token);
        assertThat(saved).hasStatusOk();
        assertThat(read(saved).get("status").asString()).isEqualTo("unlinked");
        assertThat(read(saved).get("fields").get("zoneId").asString()).isEqualTo("2001");
        assertThat(read(get(path, token)).get("fields").get("roleId").asString())
                .isEqualTo(((Map<?, ?>) first.get("fields")).get("roleId"));

        // A sign-in made with the old tag is dropped when the tag changes.
        GameAccount a = accounts.findByUserIdAndGameId(rauf.getId(), "mlbb").orElseThrow();
        a.setStatus("linked");
        a.setDisplayName("RaufTheGreat");
        accounts.saveAndFlush(a);
        MvcTestResult changed = putJson(path, tag(), token);
        assertThat(read(changed).get("status").asString()).isEqualTo("unlinked");
        assertThat(read(changed).get("displayName").isNull()).isTrue();

        assertThat(delete(path, token)).hasStatus(204);
        assertThat(accounts.findByUserIdAndGameId(rauf.getId(), "mlbb")).isEmpty();
    }

    @Test
    void onlyThePlayerOrTheAdmin() {
        UserAccount rauf = createUser(UserRole.PLAYER);
        String path = "/v1/accounts/mlbb/" + rauf.getId();
        assertError(putJson(path, tag(), null), 401, "UNAUTHORIZED");
        assertError(putJson(path, tag(), accessToken(createUser(UserRole.PLAYER))), 403, "FORBIDDEN");
        assertError(get(path, accessToken(createUser(UserRole.PLAYER))), 403, "FORBIDDEN");
        assertThat(putJson(path, tag(), accessToken(createUser(UserRole.ADMIN)))).hasStatusOk();
        // The admin can set it for a player who has no login at all.
        UserAccount noLogin = createPlayerWithoutLogin();
        assertThat(putJson("/v1/accounts/mlbb/" + noLogin.getId(), tag(), accessToken(createUser(UserRole.ADMIN)))).hasStatusOk();
    }

    @Test
    void theGameChecksItsOwnFieldsAndOneTagBelongsToOnePerson() {
        UserAccount a = createUser(UserRole.PLAYER);
        UserAccount b = createUser(UserRole.PLAYER);
        String pathA = "/v1/accounts/mlbb/" + a.getId();
        assertError(putJson(pathA, Map.of("fields", Map.of("roleId", "12ab", "zoneId", "2001")), accessToken(a)), 400, "BAD_ROLE_ID");
        assertError(putJson(pathA, Map.of("fields", Map.of("roleId", "12345678")), accessToken(a)), 400, "BAD_ZONE_ID");
        assertError(putJson("/v1/accounts/nogame/" + a.getId(), tag(), accessToken(a)), 404, "NOT_FOUND");

        var shared = tag();
        assertThat(putJson(pathA, shared, accessToken(a))).hasStatusOk();
        MvcTestResult taken = putJson("/v1/accounts/mlbb/" + b.getId(), shared, accessToken(b));
        assertError(taken, 409, "ACCOUNT_TAKEN");
        assertThat(read(taken).get("error").get("message").asString()).contains(a.getName());
    }

    @Test
    void tagsNeverShowInPublicReads() throws Exception {
        UserAccount rauf = createUser(UserRole.PLAYER);
        var t = tag();
        putJson("/v1/accounts/mlbb/" + rauf.getId(), t, accessToken(rauf));
        String players = get("/v1/players", null).getResponse().getContentAsString();
        assertThat(players).doesNotContain((String) ((Map<?, ?>) t.get("fields")).get("roleId"));
    }
}
