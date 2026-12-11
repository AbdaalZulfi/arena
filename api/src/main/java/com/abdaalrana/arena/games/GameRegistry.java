package com.abdaalrana.arena.games;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

import tools.jackson.databind.json.JsonMapper;

/** Loads every games/*.json from the classpath once at startup and validates it. */
@Component
public class GameRegistry {

    private final Map<String, GameDefinition> games = new LinkedHashMap<>();

    public GameRegistry(JsonMapper json) throws IOException {
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath*:games/*.json");
        for (Resource file : files) {
            try (InputStream in = file.getInputStream()) {
                GameDefinition game = json.readValue(in, GameDefinition.class);
                validate(game, file.getFilename());
                if (games.putIfAbsent(game.id(), game) != null) {
                    throw new IllegalStateException("Duplicate game id " + game.id());
                }
            }
        }
        if (games.isEmpty()) throw new IllegalStateException("No game definitions found under games/");
    }

    private static void validate(GameDefinition g, String file) {
        String where = "Game definition " + file + ": ";
        if (g.id() == null || !g.id().matches("[a-z0-9-]{2,20}")) throw new IllegalStateException(where + "bad id");
        if (g.name() == null || g.name().isBlank()) throw new IllegalStateException(where + "missing name");
        if (g.defaultRoles() == null || g.defaultRoles().isEmpty()) throw new IllegalStateException(where + "no default roles");
        if (g.score() == null || g.score().min() < 0 || g.score().max() < g.score().min()) {
            throw new IllegalStateException(where + "bad score range");
        }
        if (g.matchRef() != null) Pattern.compile(g.matchRef().pattern());
    }

    public Collection<GameDefinition> all() {
        return games.values();
    }

    public Optional<GameDefinition> find(String id) {
        return Optional.ofNullable(games.get(id));
    }
}
