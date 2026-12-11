package com.abdaalrana.arena.accounts;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A user's linked account in one game (at most one per game, PLAN.md 1.1). The encrypted session lives in the same row but is
 * deliberately not mapped here: nothing outside the connector (milestone 11) may load it.
 */
@Entity
@Table(name = "game_accounts")
@Getter
@Setter
@NoArgsConstructor
public class GameAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "game_id")
    private String gameId;

    @Column(name = "external_id")
    private String externalId;

    @Column(name = "display_name")
    private String displayName;

    @Column(name = "rank")
    private String rank;

    @Column(name = "avatar_url")
    private String avatarUrl;

    private String status;

    @Column(name = "linked_at")
    private Instant linkedAt;
}
