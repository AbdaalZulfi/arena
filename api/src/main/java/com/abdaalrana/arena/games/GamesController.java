package com.abdaalrana.arena.games;

import java.time.Instant;
import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.common.ArenaProperties;

@RestController
@RequestMapping("/v1/games")
public class GamesController {

    private final GameRegistry registry;
    private final ArenaProperties props;
    private final GameRepository games;

    public GamesController(GameRegistry registry, ArenaProperties props, GameRepository games) {
        this.registry = registry;
        this.props = props;
        this.games = games;
    }

    /** A game definition, whether its connector is on, and when its heroes were last synced (PLAN.md 6.2). */
    public record GameDto(GameDefinition definition, boolean connectorEnabled, @ApiNullable Instant charactersSyncedAt) {
    }

    @GetMapping
    public List<GameDto> list() {
        return registry.all().stream().map(this::toDto).toList();
    }

    public GameDto toDto(GameDefinition def) {
        Instant synced = games.findById(def.id()).map(GameEntity::getCharactersSyncedAt).orElse(null);
        return new GameDto(def, isConnectorEnabled(def), synced);
    }

    public boolean isConnectorEnabled(GameDefinition def) {
        // Only MLBB has a connector so far; it ships in milestone 11.
        return "mlbb".equals(def.connector()) && props.connectors() != null && props.connectors().mlbb();
    }
}
