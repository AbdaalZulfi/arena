package com.abdaalrana.arena.games.mlbb.matches;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** One 1v1 result (PLAN.md 3.5). The winner is stored, never derived from the scores. */
@Entity
@Table(name = "matches")
@Getter
@Setter
@NoArgsConstructor
public class Match {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "league_id")
    private Long leagueId;

    @Column(name = "season_id")
    private Long seasonId;

    @Column(name = "match_no")
    private int matchNo;

    private String role;

    @Column(name = "player1_id")
    private Long player1Id;

    @Column(name = "character1_id")
    private Long character1Id;

    @Column(name = "player2_id")
    private Long player2Id;

    @Column(name = "character2_id")
    private Long character2Id;

    @Column(name = "winner_id")
    private Long winnerId;

    private int score1;

    private int score2;

    @Column(name = "external_ref")
    private String externalRef;

    private String source = "manual";

    private String note;

    @Column(name = "idempotency_key")
    private UUID idempotencyKey;

    @Column(name = "created_by_user_id")
    private Long createdByUserId;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
