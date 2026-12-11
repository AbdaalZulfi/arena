package com.abdaalrana.arena.games;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

/** Every GameModule bean, by game id. A game definition without a module can't host leagues. */
@Component
public class GameModules {

    private final Map<String, GameModule> byGame;

    public GameModules(List<GameModule> modules) {
        this.byGame = modules.stream().collect(Collectors.toMap(GameModule::gameId, Function.identity()));
    }

    public Optional<GameModule> find(String gameId) {
        return Optional.ofNullable(byGame.get(gameId));
    }
}
