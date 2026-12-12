package com.abdaalrana.arena.games.mlbb.avatars;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** The hero a player picked as their face (PLAN.md 8.4). No row: automatic. */
@Entity
@Table(name = "mlbb_avatars")
@Getter
@Setter
@NoArgsConstructor
public class AvatarEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "character_id")
    private Long characterId;

    @Column(name = "updated_at")
    private Instant updatedAt;

    public AvatarEntity(Long userId, Long characterId, Instant updatedAt) {
        this.userId = userId;
        this.characterId = characterId;
        this.updatedAt = updatedAt;
    }
}
