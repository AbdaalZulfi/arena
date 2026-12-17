package com.abdaalrana.arena.games.mlbb.heroes;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A hero's 500 px painting, downloaded from Moonton once and served only by our API (PLAN.md 10). */
@Entity
@Table(name = "character_art")
@Getter
@Setter
@NoArgsConstructor
public class ArtEntity {

    @Id
    @Column(name = "character_id")
    private Long characterId;

    @Column(name = "content_type")
    private String contentType;

    private byte[] bytes;

    /** The Moonton URL it came from; a different URL on the next sync means download again. */
    @Column(name = "source_url")
    private String sourceUrl;

    @Column(name = "fetched_at")
    private Instant fetchedAt;
}
