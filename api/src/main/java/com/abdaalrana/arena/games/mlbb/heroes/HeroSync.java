package com.abdaalrana.arena.games.mlbb.heroes;

import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameEntity;
import com.abdaalrana.arena.games.GameRepository;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/**
 * Brings Moonton's hero list into our database (PLAN.md 10). Upserts by Moonton id, then by normalised
 * name ("Popol and Kupa", "Yi Sun-shin", "X.Borg"); never deletes. HeroRefresh runs it with the
 * portrait download, monthly and from Settings.
 */
@Service
public class HeroSync {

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

    /** True when a hero source is configured (MLBB_HERO_LIST_URL). */
    public boolean available() {
        return source.isPresent();
    }

    @Transactional
    public HeroSyncResult sync(Long actorUserId) {
        HeroSource from = source.orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "CONNECTOR_OFF",
                "Hero sync isn't set up on this server yet (MLBB_HERO_LIST_URL)."));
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
            hero.setSecondaryRole(h.secondaryRole());
            hero.setRemoteImageUrl(h.portraitUrl());
            characters.save(hero);
        }
        Instant now = clock.instant();
        GameEntity game = games.findById(MlbbModule.GAME_ID).orElseThrow();
        game.setCharactersSyncedAt(now);
        HeroSyncResult result = new HeroSyncResult(added, updated, 0, now);
        events.record(null, actorUserId, "characters.updated", result);
        return result;
    }

    static String normalise(String name) {
        String plain = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return plain.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }
}
