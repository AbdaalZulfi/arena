package com.abdaalrana.arena.leagues;

import java.time.Instant;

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

@Entity
@Table(name = "seasons")
@Getter
@Setter
@NoArgsConstructor
public class Season {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "league_id")
    private Long leagueId;

    private String name;

    @Column(name = "is_current")
    private boolean current;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    /** When it closes and the next one starts (PLAN.md 3.6); null: no end set (a game without a season rhythm). */
    @Column(name = "ends_at")
    private Instant endsAt;

    /** When the "ends in two days" push went out. */
    @Column(name = "end_notice_at")
    private Instant endNoticeAt;

    /** Who finished first, set when it closed; null: still going, or nobody did. */
    @Column(name = "champion_user_id")
    private Long championUserId;

    public Season(Long leagueId, String name, boolean current) {
        this.leagueId = leagueId;
        this.name = name;
        this.current = current;
    }

    @PrePersist
    void onCreate() {
        if (startedAt == null) startedAt = Instant.now();
    }
}
