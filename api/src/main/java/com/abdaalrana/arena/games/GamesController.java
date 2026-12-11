package com.abdaalrana.arena.games;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.common.ArenaProperties;

@RestController
@RequestMapping("/v1/games")
public class GamesController {

    private final GameRegistry registry;
    private final ArenaProperties props;

    public GamesController(GameRegistry registry, ArenaProperties props) {
        this.registry = registry;
        this.props = props;
    }

    /** A game definition plus whether its connector is switched on (PLAN.md 6.2). */
    public record GameDto(GameDefinition definition, boolean connectorEnabled) {
    }

    @GetMapping
    public List<GameDto> list() {
        return registry.all().stream().map(this::toDto).toList();
    }

    public GameDto toDto(GameDefinition def) {
        return new GameDto(def, isConnectorEnabled(def));
    }

    public boolean isConnectorEnabled(GameDefinition def) {
        // Only MLBB has a connector so far; it ships in milestone 11.
        return "mlbb".equals(def.connector()) && props.connectors() != null && props.connectors().mlbb();
    }
}
