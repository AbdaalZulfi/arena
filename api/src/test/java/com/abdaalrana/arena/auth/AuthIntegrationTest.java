package com.abdaalrana.arena.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

class AuthIntegrationTest extends IntegrationTest {

    @Test
    void bootstrapAdminIsAbdaalAndMustChangePassword() {
        UserAccount admin = users.findByUsername(BOOTSTRAP_ADMIN).orElseThrow();
        assertThat(admin.getRole()).isEqualTo(UserRole.ADMIN);
        assertThat(admin.isMustChangePassword()).isTrue();
        assertThat(admin.getName()).isEqualTo("Abdaal");

        String token = login(BOOTSTRAP_ADMIN, BOOTSTRAP_PASSWORD).get("accessToken").asString();
        assertThat(get("/v1/me", token)).hasStatusOk().bodyJson().extractingPath("$.mustChangePassword").isEqualTo(true);
        // Gate: everything except auth, /me and public reads is blocked until the password changes.
        assertError(get("/v1/admin/users", token), 403, "PASSWORD_CHANGE_REQUIRED");
        assertThat(get("/v1/games", token)).hasStatusOk();
    }

    @Test
    void wrongPasswordAndUnknownUserGiveTheSameError() {
        UserAccount user = createUser(UserRole.PLAYER);
        assertError(postJson("/v1/auth/login", Map.of("username", user.getUsername(), "password", "nope-nope-nope"), null),
                401, "BAD_CREDENTIALS");
        assertError(postJson("/v1/auth/login", Map.of("username", "nobody_here", "password", "nope-nope-nope"), null),
                401, "BAD_CREDENTIALS");
    }

    @Test
    void usernamesAreCaseInsensitive() {
        UserAccount user = createUser(UserRole.PLAYER);
        JsonNode tokens = login("  " + user.getUsername().toUpperCase() + " ", PASSWORD);
        assertThat(tokens.get("user").get("username").asString()).isEqualTo(user.getUsername());
    }

    @Test
    void loginReturnsTokensAndTheUser() {
        UserAccount user = createUser(UserRole.PLAYER);
        JsonNode tokens = login(user.getUsername(), PASSWORD);
        assertThat(tokens.get("accessToken").asString()).isNotBlank();
        assertThat(tokens.get("refreshToken").asString()).hasSizeGreaterThanOrEqualTo(43);
        assertThat(tokens.get("accessTokenExpiresAt").asString()).endsWith("Z");
        assertThat(tokens.get("user").get("role").asString()).isEqualTo("PLAYER");
        assertThat(tokens.get("user").get("id").asLong()).isEqualTo(user.getId());
        assertThat(tokens.get("user").get("name").asString()).isEqualTo(user.getName());
    }

    @Test
    void protectedRoutesNeedAValidToken() {
        assertError(get("/v1/me", null), 401, "UNAUTHORIZED");
        assertError(get("/v1/me", "not-a-jwt"), 401, "UNAUTHORIZED");
    }

    @Test
    void playersCannotUseAdminRoutes() {
        assertError(get("/v1/admin/users", accessToken(createUser(UserRole.PLAYER))), 403, "FORBIDDEN");
    }

    @Test
    void changingThePasswordClearsTheGateAndEndsOtherSessions() {
        UserAccount user = createUser(UserRole.ADMIN, true);
        JsonNode first = login(user.getUsername(), PASSWORD);
        String access = first.get("accessToken").asString();

        assertError(putPassword(access, "wrong-current-pass", "brand-new-password"), 400, "WRONG_PASSWORD");
        assertError(putPassword(access, PASSWORD, "short"), 400, "WEAK_PASSWORD");
        assertError(putPassword(access, PASSWORD, user.getUsername()), 400, "WEAK_PASSWORD");

        MvcTestResult changed = putPassword(access, PASSWORD, "brand-new-password");
        assertThat(changed).hasStatusOk().bodyJson().extractingPath("$.user.mustChangePassword").isEqualTo(false);
        String newAccess = read(changed).get("accessToken").asString();

        assertThat(get("/v1/admin/users", newAccess)).hasStatusOk();
        // The sign-in from before the change can no longer refresh.
        assertError(refresh(first.get("refreshToken").asString()), 401, "INVALID_REFRESH");
        // The new password works, the old one doesn't.
        login(user.getUsername(), "brand-new-password");
        assertError(postJson("/v1/auth/login", Map.of("username", user.getUsername(), "password", PASSWORD), null),
                401, "BAD_CREDENTIALS");
    }

    @Test
    void refreshRotatesAndReuseEndsTheWholeSignIn() {
        UserAccount user = createUser(UserRole.PLAYER);
        String a = login(user.getUsername(), PASSWORD).get("refreshToken").asString();

        MvcTestResult first = refresh(a);
        assertThat(first).hasStatusOk();
        String b = read(first).get("refreshToken").asString();
        assertThat(b).isNotEqualTo(a);

        String c = read(refresh(b)).get("refreshToken").asString();

        // Replaying an old token: likely stolen, so the family is revoked...
        assertError(refresh(a), 401, "REFRESH_REUSED");
        // ...including the newest token, which was never used.
        assertError(refresh(c), 401, "INVALID_REFRESH");
    }

    @Test
    void otherSignInsSurviveWhenOneIsRevokedByReuse() {
        UserAccount user = createUser(UserRole.PLAYER);
        String phone = login(user.getUsername(), PASSWORD).get("refreshToken").asString();
        String tablet = login(user.getUsername(), PASSWORD).get("refreshToken").asString();
        refresh(phone);
        refresh(phone); // reuse
        assertThat(refresh(tablet)).hasStatusOk();
    }

    @Test
    void logoutEndsThatSignIn() {
        UserAccount user = createUser(UserRole.PLAYER);
        JsonNode tokens = login(user.getUsername(), PASSWORD);
        String refreshToken = tokens.get("refreshToken").asString();
        assertThat(postJson("/v1/auth/logout", Map.of("refreshToken", refreshToken),
                tokens.get("accessToken").asString())).hasStatus(204);
        assertError(refresh(refreshToken), 401, "INVALID_REFRESH");
    }

    @Test
    void disablingAnAccountLocksItOutImmediately() {
        UserAccount user = createUser(UserRole.PLAYER);
        JsonNode tokens = login(user.getUsername(), PASSWORD);
        String admin = accessToken(createUser(UserRole.ADMIN));

        assertThat(patch("/v1/admin/users/" + user.getId(), Map.of("disabled", true), admin)).hasStatusOk();

        // The 15-minute access token stops working at once, not when it expires.
        assertError(get("/v1/me", tokens.get("accessToken").asString()), 401, "ACCOUNT_DISABLED");
        assertError(refresh(tokens.get("refreshToken").asString()), 401, "INVALID_REFRESH");
        assertError(postJson("/v1/auth/login", Map.of("username", user.getUsername(), "password", PASSWORD), null),
                401, "ACCOUNT_DISABLED");
    }

    @Test
    void validationErrorsListTheFields() {
        MvcTestResult result = postJson("/v1/auth/login", Map.of("username", ""), null);
        assertError(result, 400, "VALIDATION");
        assertThat(read(result).get("error").get("fields").has("password")).isTrue();
    }

    private MvcTestResult refresh(String refreshToken) {
        return postJson("/v1/auth/refresh", Map.of("refreshToken", refreshToken), null);
    }

    private MvcTestResult putPassword(String access, String current, String next) {
        return mvc.put().uri("/v1/auth/password").contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + access)
                .content(body(Map.of("currentPassword", current, "newPassword", next)))
                .exchange();
    }

    private MvcTestResult patch(String uri, Object payload, String access) {
        return mvc.patch().uri(uri).contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + access)
                .content(body(payload))
                .exchange();
    }
}
