package com.abdaalrana.arena.tournaments;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameRegistry;

/**
 * Adds every title in each game's seed file (seedTitles: a CSV with one "name" column) that the
 * database doesn't have yet. Never removes or renames one: titles already played for keep their history.
 * Runs after the games table is in step (GameCatalogSync is order 0).
 */
@Component
@Order(1)
public class TitlePoolSync implements ApplicationRunner {

    private final GameRegistry registry;
    private final TitleRepository titles;
    private final Clock clock;

    public TitlePoolSync(GameRegistry registry, TitleRepository titles, Clock clock) {
        this.registry = registry;
        this.titles = titles;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (GameDefinition game : registry.all()) {
            if (game.seedTitles() == null) continue;
            Set<String> have = new HashSet<>();
            for (Title t : titles.findByGameIdOrderByIdAsc(game.id())) have.add(t.getName().toLowerCase());
            for (String name : readNames(game.seedTitles())) {
                if (have.add(name.toLowerCase())) titles.save(new Title(game.id(), name, clock.instant()));
            }
        }
    }

    static List<String> readNames(String classpathLocation) {
        ClassPathResource file = new ClassPathResource(classpathLocation);
        try (BufferedReader in = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String header = in.readLine();
            if (header == null || !header.replace("﻿", "").trim().equals("name")) {
                throw new IllegalStateException(classpathLocation + " must start with a \"name\" header");
            }
            List<String> names = new ArrayList<>();
            String line;
            while ((line = in.readLine()) != null) {
                String name = line.trim();
                if (name.isEmpty()) continue;
                if (name.length() > 60) throw new IllegalStateException(classpathLocation + ": title too long: " + name);
                names.add(name);
            }
            return names;
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read " + classpathLocation, e);
        }
    }
}
