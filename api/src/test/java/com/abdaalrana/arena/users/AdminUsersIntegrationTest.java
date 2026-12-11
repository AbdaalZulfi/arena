package com.abdaalrana.arena.users;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;

class AdminUsersIntegrationTest extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    private com.abdaalrana.arena.events.EventsLogRepository eventsLog;

    @Test
    void theAdminGivesAPlayerALoginWithATemporaryPassword() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        UserAccount guest = createPlayerWithoutLogin();
        String username = unique("rauf");

        MvcTestResult given = postJson("/v1/admin/users/" + guest.getId() + "/login",
                Map.of("username", username, "role", "PLAYER"), admin);
        assertThat(given).hasStatus(201);
        JsonNode body = read(given);
        String temporary = body.get("temporaryPassword").asString();
        assertThat(temporary).hasSize(12);
        assertThat(body.get("user").get("name").asString()).isEqualTo(guest.getName());
        assertThat(body.get("user").get("hasLogin").asBoolean()).isTrue();
        assertThat(body.get("user").get("mustChangePassword").asBoolean()).isTrue();
        // Stored hashed, never in plain text.
        assertThat(users.findByUsername(username).orElseThrow().getPasswordHash()).doesNotContain(temporary);

        JsonNode tokens = login(username, temporary);
        assertThat(tokens.get("user").get("id").asLong()).isEqualTo(guest.getId()); // same user: the player
        assertThat(tokens.get("user").get("mustChangePassword").asBoolean()).isTrue();
    }

    @Test
    void aPlayerWithoutALoginCantSignInOrBecomeAdmin() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        UserAccount guest = createPlayerWithoutLogin();
        assertThat(guest.hasLogin()).isFalse();
        assertError(patch("/v1/admin/users/" + guest.getId(), Map.of("role", "ADMIN"), admin), 400, "LOGIN_REQUIRED");
        assertError(postJson("/v1/admin/users/" + guest.getId() + "/reset-password", Map.of(), admin), 400, "NO_LOGIN");

        JsonNode listed = findUser(admin, guest.getId());
        assertThat(listed.get("hasLogin").asBoolean()).isFalse();
        assertThat(listed.get("username").isNull()).isTrue();
    }

    @Test
    void givingALoginIsValidated() {
        UserAccount existing = createUser(UserRole.PLAYER);
        String admin = accessToken(createUser(UserRole.ADMIN));
        Long guest = createPlayerWithoutLogin().getId();
        String uri = "/v1/admin/users/" + guest + "/login";
        assertError(postJson(uri, Map.of("username", "x", "role", "PLAYER"), admin), 400, "BAD_USERNAME");
        assertError(postJson(uri, Map.of("username", existing.getUsername().toUpperCase(), "role", "PLAYER"), admin),
                409, "USERNAME_TAKEN");
        assertError(postJson(uri, Map.of("username", unique("nop"), "role", "KING"), admin), 400, "BAD_REQUEST");
        assertError(postJson("/v1/admin/users/" + existing.getId() + "/login", Map.of("username", unique("two"), "role",
                "PLAYER"), admin), 409, "HAS_LOGIN");
        assertError(postJson("/v1/admin/users/999999/login", Map.of("username", unique("nop"), "role", "PLAYER"), admin),
                404, "NOT_FOUND");
        assertError(postJson(uri, Map.of("username", unique("nop"), "role", "PLAYER"), accessToken(existing)), 403,
                "FORBIDDEN");
    }

    @Test
    void renamingAPlayerKeepsNamesUnique() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        UserAccount a = createPlayerWithoutLogin();
        UserAccount b = createPlayerWithoutLogin();
        assertError(patch("/v1/admin/users/" + a.getId(), Map.of("name", b.getName()), admin), 409, "NAME_TAKEN");
        String newName = unique("Renamed ");
        assertThat(patch("/v1/admin/users/" + a.getId(), Map.of("name", newName), admin)).hasStatusOk();
        assertThat(users.findById(a.getId()).orElseThrow().getName()).isEqualTo(newName);
    }

    @Test
    void aPlayerChangesTheirOwnName() {
        UserAccount me = createUser(UserRole.PLAYER);
        String token = accessToken(me);
        String newName = unique("Night  Owl");

        MvcTestResult renamed = putJson("/v1/me/name", Map.of("name", "  " + newName + " "), token);
        assertThat(renamed).hasStatusOk();
        String expected = newName.replaceAll("\\s+", " "); // trimmed, inner spaces collapsed
        assertThat(read(renamed).get("name").asString()).isEqualTo(expected);
        assertThat(users.findById(me.getId()).orElseThrow().getName()).isEqualTo(expected);
        assertThat(read(get("/v1/me", token)).get("name").asString()).isEqualTo(expected);
        // The same name in another case is still theirs.
        assertThat(putJson("/v1/me/name", Map.of("name", expected.toUpperCase()), token)).hasStatusOk();
    }

    @Test
    void ownNamesFollowTheSameRules() {
        UserAccount me = createUser(UserRole.PLAYER);
        UserAccount other = createPlayerWithoutLogin();
        String token = accessToken(me);
        assertError(putJson("/v1/me/name", Map.of("name", "   "), token), 400, "BAD_NAME");
        assertError(putJson("/v1/me/name", Map.of("name", "x".repeat(41)), token), 400, "BAD_NAME");
        assertError(putJson("/v1/me/name", Map.of("name", "<b>me</b>"), token), 400, "BAD_NAME");
        assertError(putJson("/v1/me/name", Map.of("name", other.getName().toLowerCase()), token), 409, "NAME_TAKEN");
        assertThat(putJson("/v1/me/name", Map.of("name", "Guest"), null)).hasStatus(401);
        assertThat(users.findById(me.getId()).orElseThrow().getName()).isEqualTo(me.getName());
    }

    @Test
    void aRenameTellsTheirLeaguesToRefresh() {
        League league = newLeague();
        long before = eventsLog.version();
        assertThat(putJson("/v1/me/name", Map.of("name", unique("Renamed ")), league.a().token())).hasStatusOk();
        assertThat(eventsLog.version()).isGreaterThan(before);
        // Renaming to the same name records nothing.
        long after = eventsLog.version();
        String current = users.findById(league.a().userId()).orElseThrow().getName();
        assertThat(putJson("/v1/me/name", Map.of("name", current), league.a().token())).hasStatusOk();
        assertThat(eventsLog.version()).isEqualTo(after);
    }

    @Test
    void resetPasswordIssuesANewTemporaryPasswordAndEndsSessions() {
        UserAccount user = createUser(UserRole.PLAYER);
        JsonNode before = login(user.getUsername(), PASSWORD);
        String admin = accessToken(createUser(UserRole.ADMIN));

        MvcTestResult reset = postJson("/v1/admin/users/" + user.getId() + "/reset-password", Map.of(), admin);
        assertThat(reset).hasStatusOk();
        String temporary = read(reset).get("temporaryPassword").asString();

        assertError(postJson("/v1/auth/refresh", Map.of("refreshToken", before.get("refreshToken").asString()), null),
                401, "INVALID_REFRESH");
        assertThat(login(user.getUsername(), temporary).get("user").get("mustChangePassword").asBoolean()).isTrue();
    }

    @Test
    void signOutEverywhereRevokesAllSessions() {
        UserAccount user = createUser(UserRole.PLAYER);
        String a = login(user.getUsername(), PASSWORD).get("refreshToken").asString();
        String b = login(user.getUsername(), PASSWORD).get("refreshToken").asString();
        String admin = accessToken(createUser(UserRole.ADMIN));

        assertThat(findUser(admin, user.getId()).get("activeSessions").asLong()).isEqualTo(2);

        assertThat(mvc.delete().uri("/v1/admin/users/" + user.getId() + "/sessions")
                .header("Authorization", "Bearer " + admin).exchange()).hasStatus(204);
        assertError(postJson("/v1/auth/refresh", Map.of("refreshToken", a), null), 401, "INVALID_REFRESH");
        assertError(postJson("/v1/auth/refresh", Map.of("refreshToken", b), null), 401, "INVALID_REFRESH");
        assertThat(findUser(admin, user.getId()).get("activeSessions").asLong()).isZero();
    }

    @Test
    void theLastEnabledAdminCannotBeDisabledOrDemoted() {
        UserAccount last = createUser(UserRole.ADMIN);
        String token = accessToken(last);
        // Temporarily make this the only enabled admin; restore the others afterwards.
        List<UserAccount> others = users.findAll().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN && !u.isDisabled() && !u.getId().equals(last.getId()))
                .toList();
        others.forEach(u -> u.setDisabledAt(Instant.now()));
        users.saveAll(others);
        try {
            assertError(patch("/v1/admin/users/" + last.getId(), Map.of("disabled", true), token), 409, "LAST_ADMIN");
            assertError(patch("/v1/admin/users/" + last.getId(), Map.of("role", "PLAYER"), token), 409, "LAST_ADMIN");
        } finally {
            others.forEach(u -> u.setDisabledAt(null));
            users.saveAll(others);
        }
        createUser(UserRole.ADMIN);
        assertThat(patch("/v1/admin/users/" + last.getId(), Map.of("role", "PLAYER"), token)).hasStatusOk();
    }

    private JsonNode findUser(String adminToken, Long id) {
        for (JsonNode node : read(get("/v1/admin/users", adminToken))) {
            if (node.get("id").asLong() == id) return node;
        }
        throw new AssertionError("user " + id + " not listed");
    }

    private MvcTestResult patch(String uri, Object payload, String access) {
        return mvc.patch().uri(uri).contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + access)
                .content(body(payload))
                .exchange();
    }
}
