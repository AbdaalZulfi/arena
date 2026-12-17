package com.abdaalrana.arena.games.mlbb.settings;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** An MLBB league's settings, picked by the admin (V17). No row: the defaults. */
@Entity
@Table(name = "mlbb_league_settings")
@Getter
@Setter
@NoArgsConstructor
public class LeagueSettingsEntity {

    /** The paintings under a light screen of ink dots; the default. */
    public static final String INK = "ink";
    /** The paintings alone, faded at their edges. */
    public static final String PAINTING = "painting";

    @Id
    @Column(name = "league_id")
    private Long leagueId;

    @Column(name = "art_style")
    private String artStyle = INK;

    @Column(name = "updated_at")
    private Instant updatedAt;

    public LeagueSettingsEntity(Long leagueId) {
        this.leagueId = leagueId;
    }
}
