package com.abdaalrana.arena.games;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Makes sure every game definition has its row in the games table (runs first at startup). */
@Component
@Order(0)
public class GameCatalogSync implements ApplicationRunner {

    private final GameRegistry registry;
    private final GameRepository games;

    public GameCatalogSync(GameRegistry registry, GameRepository games) {
        this.registry = registry;
        this.games = games;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (GameDefinition def : registry.all()) {
            GameEntity row = games.findById(def.id()).orElseGet(() -> new GameEntity(def.id(), def.name()));
            row.setName(def.name());
            games.save(row);
        }
    }
}
