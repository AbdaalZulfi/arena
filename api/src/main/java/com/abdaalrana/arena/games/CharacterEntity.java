package com.abdaalrana.arena.games;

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

/** A hero in MLBB; a "character" in generic terms (PLAN.md 1.1). */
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

    @Column(name = "external_id")
    private String externalId;

    @Column(name = "image_path")
    private String imagePath;

    @Column(name = "remote_image_url")
    private String remoteImageUrl;

    @Column(name = "cached_image_path")
    private String cachedImagePath;

    @Column(name = "cached_image_at")
    private Instant cachedImageAt;

    private boolean active = true;

    public CharacterEntity(String gameId, String name, String primaryRole) {
        this.gameId = gameId;
        this.name = name;
        this.primaryRole = primaryRole;
    }
}
