package com.abdaalrana.arena.tournaments;

import java.io.IOException;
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
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameRegistry;

/**
 * Adds every title in each game's seed file (seedTitles: a CSV with a "name" column and an optional
 * "retired" one) that the database doesn't have yet, and retires or brings back titles as the file
 * says (titles.retired_at: never drawn again, still shown in history). Never removes or renames one (a
 * rename is a migration, like V47), and never retires a title that is held or was played for: those keep their history and stay in the draw.
 * Runs after the games table is in step (GameCatalogSync is order 0).
 */
@Component
@Order(1)
public class TitlePoolSync implements ApplicationRunner {

    private final GameRegistry registry;
    private final TitleRepository titles;
    private final Clock clock;
    private final JdbcClient jdbc;

    public TitlePoolSync(GameRegistry registry, TitleRepository titles, Clock clock, JdbcClient jdbc) {
        this.registry = registry;
        this.titles = titles;
        this.clock = clock;
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (GameDefinition game : registry.all()) {
            if (game.seedTitles() == null) continue;
            Set<String> have = new HashSet<>();
            for (Title t : titles.findByGameIdOrderByIdAsc(game.id())) have.add(t.getName().toLowerCase());
            List<SeedTitle> seed = readSeed(game.seedTitles());
            for (SeedTitle t : seed) {
                if (have.add(t.name().toLowerCase())) titles.save(new Title(game.id(), t.name(), clock.instant()));
            }
            titles.flush();
            retire(game.id(), seed);
            frames(game.id(), seed);
        }
    }

    /**
     * One row of a seed file: the title, whether it is retired ("yes" in the retired column) and its frame
     * ("ornament/colour" or "ornament/colour/border", PLAN.md 9.3d).
     */
    record SeedTitle(String name, boolean retired, String frame) {

        SeedTitle(String name, boolean retired) {
            this(name, retired, null);
        }
    }

    void retire(String gameId, List<SeedTitle> seed) {
        for (SeedTitle t : seed) {
            jdbc.sql(t.retired() ? """
                    update titles set retired_at = :now
                    where game_id = :g and lower(name) = lower(:n) and retired_at is null
                      and not exists (select 1 from title_holds h where h.title_id = titles.id)
                      and not exists (select 1 from tournaments x where x.title_id = titles.id)""" : """
                    update titles set retired_at = null where game_id = :g and lower(name) = lower(:n) and retired_at is not null""")
                    .param("now", java.sql.Timestamp.from(clock.instant())).param("g", gameId).param("n", t.name()).update();
        }
    }

    private void frames(String gameId, List<SeedTitle> seed) {
        for (SeedTitle t : seed) {
            jdbc.sql("update titles set frame = :f where game_id = :g and lower(name) = lower(:n) and frame is distinct from :f")
                    .param("f", t.frame()).param("g", gameId).param("n", t.name()).update();
        }
    }

    static List<SeedTitle> readSeed(String classpathLocation) {
        try (var in = new ClassPathResource(classpathLocation).getInputStream()) {
            return parse(classpathLocation, new String(in.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read " + classpathLocation, e);
        }
    }

    static List<SeedTitle> parse(String where, String text) {
        List<String> lines = text.replace("\uFEFF", "").lines().toList();
        String header = lines.isEmpty() ? "" : lines.get(0).trim();
        int columns = switch (header) {
            case "name" -> 1;
            case "name,retired" -> 2;
            case "name,retired,frame" -> 3;
            default -> throw new IllegalStateException(where + " must start with a \"name\" header");
        };
        List<SeedTitle> out = new ArrayList<>();
        for (String line : lines.subList(1, lines.size())) {
            if (line.isBlank()) continue;
            String[] cells = line.split(",", -1);
            String name = cells[0].trim();
            boolean retired = columns >= 2 && cells.length > 1 && cells[1].trim().equalsIgnoreCase("yes");
            String frame = columns >= 3 && cells.length > 2 && !cells[2].isBlank() ? cells[2].trim() : null;
            if (name.length() > 60) throw new IllegalStateException(where + ": title too long: " + name);
            if (frame != null && !frame.matches("[a-z]+/[a-z]+(/[a-z-]+)?")) throw new IllegalStateException(where + ": bad frame for " + name);
            out.add(new SeedTitle(name, retired, frame));
        }
        return out;
    }
}
