package com.abdaalrana.arena.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.support.MutableClock;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRole;

class RateLimitTest extends IntegrationTest {

    @Test
    void slidingWindowAllowsTheLimitThenRecovers() {
        MutableClock time = new MutableClock();
        RateLimiter limiter = new RateLimiter(time);
        for (int i = 0; i < 20; i++) assertThat(limiter.tryAcquire("ip:1.2.3.4", 20, Duration.ofMinutes(15))).isTrue();
        assertThat(limiter.tryAcquire("ip:1.2.3.4", 20, Duration.ofMinutes(15))).isFalse();
        assertThat(limiter.tryAcquire("ip:5.6.7.8", 20, Duration.ofMinutes(15))).isTrue();
        time.advance(Duration.ofMinutes(16));
        assertThat(limiter.tryAcquire("ip:1.2.3.4", 20, Duration.ofMinutes(15))).isTrue();
    }

    @Test
    void fiveWrongPasswordsLockTheUsernameForFifteenMinutes() {
        UserAccount user = createUser(UserRole.PLAYER);
        for (int i = 0; i < 5; i++) {
            assertError(postJson("/v1/auth/login", Map.of("username", user.getUsername(), "password", "wrong-guess-" + i),
                    null), 401, "BAD_CREDENTIALS");
        }
        // Even the right password is refused now...
        assertError(postJson("/v1/auth/login", Map.of("username", user.getUsername(), "password", PASSWORD), null), 429,
                "TOO_MANY_ATTEMPTS");
        // ...until the window passes.
        clock.advance(Duration.ofMinutes(16));
        login(user.getUsername(), PASSWORD);
    }

    @Test
    void sixtyOneWritesInAMinuteAreTooMany() {
        String token = accessToken(createUser(UserRole.PLAYER));
        for (int i = 0; i < 60; i++) {
            assertThat(delete("/v1/mlbb/leagues/999999/matches/1/undo", token).getResponse().getStatus()).isEqualTo(404);
        }
        assertError(delete("/v1/mlbb/leagues/999999/matches/1/undo", token), 429, "TOO_MANY_REQUESTS");
    }
}
