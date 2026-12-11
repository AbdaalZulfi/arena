package com.abdaalrana.arena.games;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "games")
@Getter
@Setter
@NoArgsConstructor
public class GameEntity {

    @Id
    private String id;

    private String name;

    private boolean active = true;

    /** When the connector last synced this game's characters (heroes); null = never. */
    @Column(name = "characters_synced_at")
    private Instant charactersSyncedAt;

    public GameEntity(String id, String name) {
        this.id = id;
        this.name = name;
    }
}
