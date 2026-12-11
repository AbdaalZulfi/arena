package com.abdaalrana.arena.users;

import java.time.Clock;
import java.util.List;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.Secrets;
import com.abdaalrana.arena.auth.TokenService;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.users.AdminUserDtos.AdminUser;
import com.abdaalrana.arena.users.AdminUserDtos.LoginGiven;
import com.abdaalrana.arena.users.AdminUserDtos.UpdateUserRequest;

/**
 * Player and login management for the admin (PLAN.md 3.1). New players without a login come from a
 * league's player list (PUT members); here the admin gives them a login, resets it or disables it.
 * There is always at least one enabled admin.
 */
@Service
public class AdminUserService {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final TokenService tokens;
    private final Clock clock;

    public AdminUserService(UserRepository users, PasswordEncoder encoder, TokenService tokens, Clock clock) {
        this.users = users;
        this.encoder = encoder;
        this.tokens = tokens;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AdminUser> list() {
        return users.findAllByOrderByNameAsc().stream().map(this::toDto).toList();
    }

    @Transactional
    public LoginGiven giveLogin(Long id, String rawUsername, UserRole role) {
        UserAccount user = require(id);
        if (user.hasLogin()) throw ApiException.conflict("HAS_LOGIN", user.getName() + " already has a login.");
        String username = Usernames.normalize(rawUsername);
        if (!Usernames.isValid(username)) {
            throw ApiException.badRequest("BAD_USERNAME", "Usernames are 3-24 characters: a-z, 0-9, _ and .");
        }
        if (users.findByUsername(username).isPresent()) {
            throw ApiException.conflict("USERNAME_TAKEN", "That username is taken.");
        }
        String temporary = Secrets.newTemporaryPassword();
        user.giveLogin(username, encoder.encode(temporary), role);
        users.saveAndFlush(user);
        return new LoginGiven(toDto(user), temporary);
    }

    @Transactional
    public AdminUser update(Long id, UpdateUserRequest req) {
        UserAccount user = require(id);
        boolean losesAdmin = user.getRole() == UserRole.ADMIN && !user.isDisabled()
                && ((req.role() != null && req.role() != UserRole.ADMIN) || Boolean.TRUE.equals(req.disabled()));
        if (losesAdmin && users.countByRoleAndDisabledAtIsNull(UserRole.ADMIN) <= 1) {
            throw ApiException.conflict("LAST_ADMIN", "There must always be at least one enabled admin.");
        }
        if (req.role() == UserRole.ADMIN && !user.hasLogin()) {
            throw ApiException.badRequest("LOGIN_REQUIRED", "Give " + user.getName() + " a login first.");
        }
        if (req.name() != null && !req.name().trim().equals(user.getName())) {
            String name = req.name().trim();
            users.findByName(name).ifPresent(other -> {
                throw ApiException.conflict("NAME_TAKEN", "Another player is already called " + name + ".");
            });
            user.setName(name);
        }
        if (req.role() != null) user.setRole(req.role());
        if (req.disabled() != null) {
            if (req.disabled() && !user.isDisabled()) {
                user.setDisabledAt(clock.instant());
                tokens.revokeAll(user.getId());
            } else if (!req.disabled()) {
                user.setDisabledAt(null);
            }
        }
        users.saveAndFlush(user);
        return toDto(user);
    }

    /** New temporary password, must change at next sign-in, every session ended. */
    @Transactional
    public String resetPassword(Long id) {
        UserAccount user = require(id);
        if (!user.hasLogin()) throw ApiException.badRequest("NO_LOGIN", user.getName() + " has no login.");
        String temporary = Secrets.newTemporaryPassword();
        user.setPasswordHash(encoder.encode(temporary));
        user.setMustChangePassword(true);
        tokens.revokeAll(id);
        return temporary;
    }

    @Transactional
    public void revokeSessions(Long id) {
        require(id);
        tokens.revokeAll(id);
    }

    private UserAccount require(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("Player"));
    }

    private AdminUser toDto(UserAccount u) {
        return new AdminUser(u.getId(), u.getName(), u.getUsername(), u.getRole(), u.hasLogin(),
                u.hasLogin() && u.isMustChangePassword(), u.isDisabled(), u.getLastLoginAt(),
                u.hasLogin() ? tokens.activeSessions(u.getId()) : 0);
    }
}
