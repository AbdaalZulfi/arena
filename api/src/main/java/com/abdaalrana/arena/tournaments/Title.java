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

/** One title in a game's pool (PLAN.md 3.9). Rows are only ever added. */
@Entity
@Table(name = "titles")
@Getter
@Setter
@NoArgsConstructor
public class Title {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "game_id")
    private String gameId;

    private String name;

    @Column(name = "created_at")
    private Instant createdAt;

    /** Its frame, "ornament/colour" (PLAN.md 9.3d); null for retired titles. */
    private String frame;

    /** Retired: never drawn again, still shown in history (PLAN.md 3.9). */
    @Column(name = "retired_at")
    private Instant retiredAt;

    public Title(String gameId, String name, Instant createdAt) {
        this.gameId = gameId;
        this.name = name;
        this.createdAt = createdAt;
    }
}
