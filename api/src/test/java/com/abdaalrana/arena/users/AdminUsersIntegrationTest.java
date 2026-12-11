package com.abdaalrana.arena.users;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.support.IntegrationTest;

class AdminUsersIntegrationTest extends IntegrationTest {

    @Test
    void adminCreatesAPlayerWhoMustChangeTheTemporaryPassword() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        String username = unique("rauf");
        String personName = unique("Rauf ");

        MvcTestResult created = postJson("/v1/admin/users",
                Map.of("username", username, "role", "PLAYER", "newPersonName", personName), admin);
        assertThat(created).hasStatus(201);
        JsonNode body = read(created);
        String temporary = body.get("temporaryPassword").asString();
        assertThat(temporary).hasSize(12);
        assertThat(body.get("user").get("person").get("name").asString()).isEqualTo(personName);
        assertThat(body.get("user").get("mustChangePassword").asBoolean()).isTrue();
        // Stored hashed, never in plain text.
        assertThat(users.findByUsername(username).orElseThrow().getPasswordHash()).doesNotContain(temporary);

        JsonNode tokens = login(username, temporary);
        assertThat(tokens.get("user").get("mustChangePassword").asBoolean()).isTrue();
    }

    @Test
    void adminCanLinkAnExistingPlayer() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        Person person = people.save(new Person(unique("Arsalan ")));
        MvcTestResult created = postJson("/v1/admin/users",
                Map.of("username", unique("ars"), "role", "PLAYER", "personId", person.getId()), admin);
        assertThat(created).hasStatus(201).bodyJson().extractingPath("$.user.person.id").isEqualTo(person.getId().intValue());

        // The same person can't get a second account.
        assertError(postJson("/v1/admin/users",
                Map.of("username", unique("ars"), "role", "PLAYER", "personId", person.getId()), admin),
                409, "PERSON_HAS_ACCOUNT");
    }

    @Test
    void createRejectsBadInput() {
        UserAccount existing = createUser(UserRole.PLAYER);
        String admin = accessToken(createUser(UserRole.ADMIN));
        assertError(postJson("/v1/admin/users", Map.of("username", "x", "role", "PLAYER", "newPersonName", "X"), admin),
                400, "BAD_USERNAME");
        assertError(postJson("/v1/admin/users",
                Map.of("username", existing.getUsername().toUpperCase(), "role", "PLAYER", "newPersonName", unique("P ")),
                admin), 409, "USERNAME_TAKEN");
        assertError(postJson("/v1/admin/users", Map.of("username", unique("nop"), "role", "PLAYER"), admin),
                400, "PERSON_REQUIRED");
        assertError(postJson("/v1/admin/users", Map.of("username", unique("nop"), "role", "KING"), admin),
                400, "BAD_REQUEST");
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

        JsonNode listed = findUser(admin, user.getId());
        assertThat(listed.get("activeSessions").asLong()).isEqualTo(2);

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
        // With a second admin around, demoting works.
        createUser(UserRole.ADMIN);
        assertThat(patch("/v1/admin/users/" + last.getId(), Map.of("role", "PLAYER"), token)).hasStatusOk();
    }

    @Test
    void updatingAMissingUserIs404() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        Map<String, Object> payload = new HashMap<>();
        payload.put("disabled", false);
        assertError(patch("/v1/admin/users/999999", payload, admin), 404, "NOT_FOUND");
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
