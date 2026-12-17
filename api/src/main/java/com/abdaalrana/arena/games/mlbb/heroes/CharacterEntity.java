package com.abdaalrana.arena.games.mlbb.heroes;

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

/** A hero (table characters). Synced from Moonton monthly; no uploads (PLAN.md 10). */
@Entity
@Table(name = "characters")
@Getter
@Setter
@NoArgsConstructor
public class CharacterEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "game_id")
    private String gameId;

    private String name;

    @Column(name = "primary_role")
    private String primaryRole;

    /** A second role Moonton lists for the hero (e.g. Esmeralda: Tank, then Mage); null when it has one. */
    @Column(name = "secondary_role")
    private String secondaryRole;

    @Column(name = "external_id")
    private String externalId;

    @Column(name = "remote_image_url")
    private String remoteImageUrl;


    /** When a portrait was stored (table character_portraits); null = initials only. */
    @Column(name = "portrait_at")
    private Instant portraitAt;

    /** Moonton's 500 px painting of the hero (head_big), and when we stored it (table character_art). */
    @Column(name = "remote_art_url")
    private String remoteArtUrl;

    @Column(name = "art_at")
    private Instant artAt;

    private boolean active = true;

    public CharacterEntity(String gameId, String name, String primaryRole) {
        this.gameId = gameId;
        this.name = name;
        this.primaryRole = primaryRole;
    }
}
