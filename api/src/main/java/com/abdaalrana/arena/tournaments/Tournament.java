package com.abdaalrana.arena.tournaments;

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

/** A tournament, played for a title (PLAN.md 3.9). Status: announced, live, finished, cancelled. */
@Entity
@Table(name = "tournaments")
@Getter
@Setter
@NoArgsConstructor
public class Tournament {

    public static final String ANNOUNCED = "announced";
    public static final String LIVE = "live";
    public static final String FINISHED = "finished";
    public static final String CANCELLED = "cancelled";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "league_id")
    private Long leagueId;

    @Column(name = "season_id")
    private Long seasonId;

    @Column(name = "title_id")
    private Long titleId;

    @Column(name = "defender_user_id")
    private Long defenderUserId;

    /** The power card on the line (PLAN.md 3.9), drawn when announced; null: none this time. */
    @Column(name = "card_on_line")
    private Long cardOnLine;

    /**
     * A Challenge's other title on the line (owner 2026-12-18): one of the challenger's (createdBy), picked
     * by the holder. Null until it's picked, and for every other tournament.
     */
    @Column(name = "stake_title_id")
    private Long stakeTitleId;

    /** When Arena draws the stake itself, if the holder hasn't picked by then. */
    @Column(name = "stake_due_at")
    private Instant stakeDueAt;

    private String status = ANNOUNCED;

    /** round_robin or climb (Bracket.FORMATS). */
    private String format;

    @Column(name = "join_by")
    private Instant joinBy;

    @Column(name = "starts_at")
    private Instant startsAt;

    @Column(name = "champion_user_id")
    private Long championUserId;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    /** When the "entries close in an hour" push went out (once per tournament). */
    @Column(name = "reminder_sent_at")
    private Instant reminderSentAt;

    public boolean isOpen() {
        return ANNOUNCED.equals(status) || LIVE.equals(status);
    }
}
