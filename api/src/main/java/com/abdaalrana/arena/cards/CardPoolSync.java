package com.abdaalrana.arena.cards;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameRegistry;

/**
 * Keeps each game's deck in step with its seed file (seedCards: key, name, kind, rarity, title, cooldown,
 * description), adding new cards and updating changed ones by key; never deletes one (holds keep their
 * history). Runs after the title pool (TitlePoolSync is order 1). At release, a card whose title was
 * already held goes to that title's holder, once (holds that began after the card existed get nothing).
 */
@Component
@Order(2)
public class CardPoolSync implements ApplicationRunner {

    static final Map<String, Integer> RARITY = Map.of("common", 1, "rare", 2, "epic", 3, "legendary", 4);

    private final GameRegistry registry;
    private final JdbcClient jdbc;
    private final Clock clock;

    public CardPoolSync(GameRegistry registry, JdbcClient jdbc, Clock clock) {
        this.registry = registry;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    record SeedCard(String key, String name, String kind, int rarity, String title, String cooldown, String description) {
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (GameDefinition game : registry.all()) {
            if (game.seedCards() == null) continue;
            for (SeedCard c : readSeed(game.seedCards())) upsert(game.id(), c);
            grantAtRelease(game.id());
        }
    }

    private void upsert(String gameId, SeedCard c) {
        Long titleId = jdbc.sql("select id from titles where game_id = :g and lower(name) = lower(:n)")
                .param("g", gameId).param("n", c.title()).query(Long.class).optional()
                .orElseThrow(() -> new IllegalStateException("Card " + c.key() + ": no title " + c.title()));
        jdbc.sql("""
                insert into cards (game_id, key, name, kind, rarity, title_id, cooldown, description, created_at)
                values (:g, :k, :n, :kind, :r, :t, :cd, :d, :at)
                on conflict (game_id, key) do update set name = excluded.name, kind = excluded.kind, rarity = excluded.rarity,
                    title_id = excluded.title_id, cooldown = excluded.cooldown, description = excluded.description""")
                .param("g", gameId).param("k", c.key()).param("n", c.name()).param("kind", c.kind()).param("r", c.rarity())
                .param("t", titleId).param("cd", c.cooldown()).param("d", c.description())
                .param("at", Timestamp.from(clock.instant())).update();
    }

    /**
     * A title held since before its card existed: its holder (an active member) gets the card, unless that
     * league has ever had a hold of it. Later holders win cards in tournaments instead.
     */
    void grantAtRelease(String gameId) {
        jdbc.sql("""
                insert into card_holds (league_id, card_id, user_id, tournament_id, since)
                select h.league_id, c.id, h.user_id, null, :now
                from cards c join title_holds h on h.title_id = c.title_id and h.until is null and h.since < c.created_at
                where c.game_id = :g
                  and exists (select 1 from league_members m where m.league_id = h.league_id and m.user_id = h.user_id and m.active)
                  and not exists (select 1 from card_holds x where x.league_id = h.league_id and x.card_id = c.id)""")
                .param("g", gameId).param("now", Timestamp.from(clock.instant())).update();
    }

    static List<SeedCard> readSeed(String classpathLocation) {
        try (var in = new ClassPathResource(classpathLocation).getInputStream()) {
            return parse(classpathLocation, new String(in.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read " + classpathLocation, e);
        }
    }

    static List<SeedCard> parse(String where, String text) {
        List<String> lines = text.replace("﻿", "").lines().filter(l -> !l.isBlank()).toList();
        if (lines.isEmpty() || !lines.get(0).trim().equals("key,name,kind,rarity,title,cooldown,description")) {
            throw new IllegalStateException(where + " must start with key,name,kind,rarity,title,cooldown,description");
        }
        List<SeedCard> out = new ArrayList<>();
        for (String line : lines.subList(1, lines.size())) {
            List<String> f = cells(line);
            if (f.size() != 7) throw new IllegalStateException(where + ": 7 cells expected: " + line);
            Integer rarity = RARITY.get(f.get(3));
            if (rarity == null) throw new IllegalStateException(where + ": bad rarity in " + line);
            out.add(new SeedCard(f.get(0), f.get(1), f.get(2), rarity, f.get(4), f.get(5), f.get(6)));
        }
        return out;
    }

    /** One CSV line: commas split cells; a cell in double quotes may hold commas and "" for a quote. */
    static List<String> cells(String line) {
        List<String> out = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (quoted) {
                if (ch == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cur.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else {
                    cur.append(ch);
                }
            } else if (ch == '"') {
                quoted = true;
            } else if (ch == ',') {
                out.add(cur.toString());
                cur.setLength(0);
            } else {
                cur.append(ch);
            }
        }
        out.add(cur.toString());
        return out;
    }
}
