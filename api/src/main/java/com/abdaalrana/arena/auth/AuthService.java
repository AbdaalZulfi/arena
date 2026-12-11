package com.abdaalrana.arena.auth;

import java.time.Clock;
import java.time.Duration;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthDtos.Me;
import com.abdaalrana.arena.auth.AuthDtos.PersonRef;
import com.abdaalrana.arena.auth.AuthDtos.TokenResponse;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.common.RateLimiter;
import com.abdaalrana.arena.people.PersonRepository;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;
import com.abdaalrana.arena.users.Usernames;

@Service
public class AuthService {

    private final UserRepository users;
    private final PersonRepository people;
    private final PasswordEncoder encoder;
    private final TokenService tokens;
    private final Clock clock;
    private final RateLimiter limiter;
    private final ArenaProperties.RateLimits limits;
    /** Checked against when the username doesn't exist, so both failures take similar time. */
    private final String dummyHash;

    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);

    public AuthService(UserRepository users, PersonRepository people, PasswordEncoder encoder, TokenService tokens,
            Clock clock, RateLimiter limiter, ArenaProperties props) {
        this.users = users;
        this.people = people;
        this.encoder = encoder;
        this.tokens = tokens;
        this.clock = clock;
        this.limiter = limiter;
        this.limits = props.rateLimits();
        this.dummyHash = encoder.encode(Secrets.newRefreshToken());
    }

    @Transactional
    public TokenResponse login(String username, String password, String deviceName, String clientIp) {
        String normalized = Usernames.normalize(username);
        String failuresKey = "login-fail:" + normalized;
        // PLAN.md 6.1: 20 attempts per IP and 5 failures per username in 15 minutes.
        if (!limiter.tryAcquire("login-ip:" + clientIp, limits.loginAttemptsPerIp(), LOGIN_WINDOW)
                || limiter.isExhausted(failuresKey, limits.loginFailuresPerUser(), LOGIN_WINDOW)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS",
                    "Too many sign-in attempts. Wait 15 minutes and try again.");
        }
        UserAccount user = users.findByUsername(normalized).orElse(null);
        boolean matches = encoder.matches(password, user == null ? dummyHash : user.getPasswordHash());
        if (user == null || !matches) {
            limiter.record(failuresKey);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Wrong username or password.");
        }
        limiter.clear(failuresKey);
        if (user.isDisabled()) throw TokenService.unauthorized("ACCOUNT_DISABLED");
        user.setLastLoginAt(clock.instant());
        return respond(user, tokens.startSession(user, deviceName));
    }

    public TokenResponse refresh(String refreshToken) {
        TokenService.Rotation rotation = tokens.rotate(refreshToken);
        if (rotation.failed()) throw TokenService.unauthorized(rotation.failureCode());
        UserAccount user = users.findById(rotation.userId()).orElseThrow(() -> TokenService.unauthorized("INVALID_REFRESH"));
        if (user.isDisabled()) {
            tokens.revokeAll(user.getId());
            throw TokenService.unauthorized("ACCOUNT_DISABLED");
        }
        TokenService.AccessToken access = tokens.accessToken(user);
        return new TokenResponse(access.value(), access.expiresAt(), rotation.newRefreshToken(), me(user));
    }

    public void logout(String refreshToken, Long userId) {
        tokens.revokeFamilyOf(refreshToken, userId);
    }

    /** Sets a new password, clears must-change, ends every other sign-in and starts a fresh one. */
    @Transactional
    public TokenResponse changePassword(Long userId, String current, String next, String deviceName) {
        UserAccount user = users.findById(userId).orElseThrow(() -> TokenService.unauthorized("INVALID_SESSION"));
        if (!encoder.matches(current, user.getPasswordHash())) {
            throw ApiException.badRequest("WRONG_PASSWORD", "The current password is wrong.");
        }
        PasswordPolicy.check(next, user.getUsername());
        if (encoder.matches(next, user.getPasswordHash())) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Choose a password you haven't used here.");
        }
        user.setPasswordHash(encoder.encode(next));
        user.setMustChangePassword(false);
        tokens.revokeAll(userId);
        return respond(user, tokens.startSession(user, deviceName));
    }

    public Me me(UserAccount user) {
        PersonRef person = user.getPersonId() == null ? null
                : people.findById(user.getPersonId()).map(p -> new PersonRef(p.getId(), p.getName())).orElse(null);
        return new Me(user.getId(), user.getUsername(), user.getRole(), person, user.isMustChangePassword());
    }

    public Me me(Long userId) {
        return me(users.findById(userId).orElseThrow(() -> TokenService.unauthorized("INVALID_SESSION")));
    }

    private TokenResponse respond(UserAccount user, TokenService.Issued issued) {
        return new TokenResponse(issued.access().value(), issued.access().expiresAt(), issued.refreshToken(), me(user));
    }
}
