package com.abdaalrana.arena.users;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A player (PLAN.md 3.1). The login is optional: a player without a username and password appears
 * in matches but can't sign in. Usernames are stored lowercase.
 */
@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class UserAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Display name, unique, e.g. "Rauf". */
    private String name;

    /** Null when the player has no login. */
    private String username;

    @Column(name = "password_hash")
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    private UserRole role = UserRole.PLAYER;

    @Column(name = "must_change_password")
    private boolean mustChangePassword = true;

    @Column(name = "disabled_at")
    private Instant disabledAt;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    /** A player without a login. */
    public UserAccount(String name) {
        this.name = name;
        this.role = UserRole.PLAYER;
        this.mustChangePassword = false;
    }

    /** A player with a login. */
    public UserAccount(String name, String username, String passwordHash, UserRole role) {
        this.name = name;
        this.username = username;
        this.passwordHash = passwordHash;
        this.role = role;
    }

    public boolean hasLogin() {
        return username != null;
    }

    public boolean isDisabled() {
        return disabledAt != null;
    }

    public void giveLogin(String username, String passwordHash, UserRole role) {
        this.username = username;
        this.passwordHash = passwordHash;
        this.role = role;
        this.mustChangePassword = true;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
