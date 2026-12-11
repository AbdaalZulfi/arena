package com.abdaalrana.arena.auth;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.users.UserAccount;

/** Issues access tokens (JWT, 15 min) and rotates refresh tokens (opaque, 90 days). */
@Service
public class TokenService {

    private final JwtEncoder encoder;
    private final RefreshTokenRepository refreshTokens;
    private final ArenaProperties props;
    private final Clock clock;

    public TokenService(JwtEncoder encoder, RefreshTokenRepository refreshTokens, ArenaProperties props, Clock clock) {
        this.encoder = encoder;
        this.refreshTokens = refreshTokens;
        this.props = props;
        this.clock = clock;
    }

    public record AccessToken(String value, Instant expiresAt) {
    }

    public record Issued(AccessToken access, String refreshToken) {
    }

    public AccessToken accessToken(UserAccount user) {
        Instant now = clock.instant();
        Instant expires = now.plus(props.jwt().accessTtl());
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .subject(String.valueOf(user.getId()))
                .issuedAt(now)
                .expiresAt(expires)
                .claim("role", user.getRole().name());
        if (user.getPersonId() != null) claims.claim("personId", user.getPersonId());
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String value = encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
        return new AccessToken(value, expires);
    }

    /** A new sign-in on a device: a fresh token family. */
    @Transactional
    public Issued startSession(UserAccount user, String deviceName) {
        return new Issued(accessToken(user), storeRefreshToken(user.getId(), UUID.randomUUID(), deviceName));
    }

    /** Result of a refresh: either new tokens for a user, or a rejection (decided after the DB work commits). */
    public record Rotation(Long userId, String newRefreshToken, String failureCode) {
        boolean failed() {
            return failureCode != null;
        }
    }

    /**
     * Rotates a refresh token. Reusing an already-used token revokes the whole family (likely theft).
     * Never throws for a bad token, so the family revocation is committed; the caller turns the
     * failure into a 401.
     */
    @Transactional
    public Rotation rotate(String rawToken) {
        Instant now = clock.instant();
        RefreshToken token = refreshTokens.findByHashForUpdate(Secrets.sha256(rawToken)).orElse(null);
        if (token == null || token.getRevokedAt() != null || !token.getExpiresAt().isAfter(now)) {
            return new Rotation(null, null, "INVALID_REFRESH");
        }
        if (token.getUsedAt() != null) {
            refreshTokens.revokeFamily(token.getFamilyId(), now);
            return new Rotation(null, null, "REFRESH_REUSED");
        }
        token.setUsedAt(now);
        String next = storeRefreshToken(token.getUserId(), token.getFamilyId(), token.getDeviceName());
        return new Rotation(token.getUserId(), next, null);
    }

    @Transactional
    public void revokeFamilyOf(String rawToken, Long userId) {
        refreshTokens.findByHashForUpdate(Secrets.sha256(rawToken))
                .filter(t -> t.getUserId().equals(userId))
                .ifPresent(t -> refreshTokens.revokeFamily(t.getFamilyId(), clock.instant()));
    }

    @Transactional
    public void revokeAll(Long userId) {
        refreshTokens.revokeAllForUser(userId, clock.instant());
    }

    public long activeSessions(Long userId) {
        return refreshTokens.countActiveFamilies(userId, clock.instant());
    }

    private String storeRefreshToken(Long userId, UUID family, String deviceName) {
        String raw = Secrets.newRefreshToken();
        Instant now = clock.instant();
        RefreshToken row = new RefreshToken();
        row.setUserId(userId);
        row.setFamilyId(family);
        row.setTokenHash(Secrets.sha256(raw));
        row.setDeviceName(deviceName);
        row.setCreatedAt(now);
        row.setExpiresAt(now.plus(props.jwt().refreshTtl()));
        refreshTokens.save(row);
        return raw;
    }

    static ApiException unauthorized(String code) {
        String message = switch (code) {
            case "REFRESH_REUSED" -> "This sign-in was used elsewhere and has been ended. Sign in again.";
            case "ACCOUNT_DISABLED" -> "This account is disabled.";
            default -> "Your session has ended. Sign in again.";
        };
        return new ApiException(HttpStatus.UNAUTHORIZED, code, message);
    }
}
