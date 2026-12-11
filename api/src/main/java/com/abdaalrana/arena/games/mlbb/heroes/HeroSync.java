package com.abdaalrana.arena.games.mlbb.heroes;

import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameEntity;
import com.abdaalrana.arena.games.GameRepository;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/**
 * Keeps the hero list current from Moonton (PLAN.md 10): monthly on the 1st at 04:00 UTC, and on
 * demand from Settings. Upserts by Moonton id, then by normalised name ("Popol and Kupa",
 * "Yi Sun-shin", "X.Borg"); never deletes. Portrait download comes with the connector.
 */
@Service
public class HeroSync {

    private static final Logger log = LoggerFactory.getLogger(HeroSync.class);

    private final Optional<HeroSource> source;
    private final CharacterRepository characters;
    private final GameRepository games;
    private final EventLog events;
    private final Clock clock;

    public HeroSync(Optional<HeroSource> source, CharacterRepository characters, GameRepository games, EventLog events,
            Clock clock) {
        this.source = source;
        this.characters = characters;
        this.games = games;
        this.events = events;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 4 1 * *", zone = "UTC")
    public void monthly() {
        if (source.isEmpty()) return;
        try {
            HeroSyncResult r = sync(null);
            log.info("Monthly hero sync: {} added, {} updated.", r.added(), r.updated());
        } catch (RuntimeException e) {
            log.warn("Monthly hero sync failed: {}", e.getMessage());
        }
    }

    @Transactional
    public HeroSyncResult sync(Long actorUserId) {
        HeroSource from = source.orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "CONNECTOR_OFF",
                "Hero sync needs the MLBB connector, which isn't switched on yet."));
        Map<String, CharacterEntity> byName = new HashMap<>();
        Map<String, CharacterEntity> byExternal = new HashMap<>();
        for (CharacterEntity c : characters.findByGameIdOrderByNameAsc(MlbbModule.GAME_ID)) {
            byName.put(normalise(c.getName()), c);
            if (c.getExternalId() != null) byExternal.put(c.getExternalId(), c);
        }
        int added = 0;
        int updated = 0;
        for (HeroSource.SourceHero h : from.fetchAll()) {
            CharacterEntity hero = h.externalId() == null ? null : byExternal.get(h.externalId());
            if (hero == null) hero = byName.get(normalise(h.name()));
            if (hero == null) {
                hero = new CharacterEntity(MlbbModule.GAME_ID, h.name(), h.primaryRole());
                added++;
            } else {
                updated++;
            }
            hero.setExternalId(h.externalId());
            hero.setPrimaryRole(h.primaryRole());
            hero.setRemoteImageUrl(h.portraitUrl());
            characters.save(hero);
        }
        Instant now = clock.instant();
        GameEntity game = games.findById(MlbbModule.GAME_ID).orElseThrow();
        game.setCharactersSyncedAt(now);
        HeroSyncResult result = new HeroSyncResult(added, updated, now);
        events.record(null, actorUserId, "characters.updated", result);
        return result;
    }

    static String normalise(String name) {
        String plain = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return plain.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }
}
