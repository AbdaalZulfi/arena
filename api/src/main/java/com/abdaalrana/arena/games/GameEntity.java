package com.abdaalrana.arena.games;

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

    public GameEntity(String id, String name) {
        this.id = id;
        this.name = name;
    }
}
