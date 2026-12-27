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
 * name ("Popol and Kupa", "Yi Sun-shin", "X.Borg"); never deletes. Each hero's skills and traits come with
 * the list and are stored with it (HeroSkills, HeroTraits). HeroRefresh runs it with the picture downloads, weekly.
 */
@Service
public class HeroSync {

    private static final Logger log = LoggerFactory.getLogger(HeroSync.class);

    private final Optional<HeroSource> source;
    private final CharacterRepository characters;
    private final GameRepository games;
    private final EventLog events;
    private final Clock clock;
    private final MlbbModule module;
    private final HeroSkills skills;
    private final HeroTraits traits;
    private final HeroRelations relations;

    public HeroSync(Optional<HeroSource> source, CharacterRepository characters, GameRepository games, EventLog events,
            Clock clock, MlbbModule module, HeroSkills skills, HeroTraits traits, HeroRelations relations) {
        this.relations = relations;
        this.source = source;
        this.characters = characters;
        this.games = games;
        this.events = events;
        this.clock = clock;
        this.module = module;
        this.skills = skills;
        this.traits = traits;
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
        // The game's own roles (Moonton's six), matched without caring about case, so a hero always
        // lands on roles the wheel and picker know.
        Map<String, String> known = new HashMap<>();
        for (var r : module.definition().defaultRoles()) known.put(r.name().toLowerCase(Locale.ROOT), r.name());
        int added = 0;
        int updated = 0;
        for (HeroSource.SourceHero h : from.fetchAll()) {
            CharacterEntity hero = h.externalId() == null ? null : byExternal.get(h.externalId());
            if (hero == null) hero = byName.get(normalise(h.name()));
            String primary = h.primaryRole() == null ? null : known.get(h.primaryRole().trim().toLowerCase(Locale.ROOT));
            String second = h.secondaryRole() == null ? null : known.get(h.secondaryRole().trim().toLowerCase(Locale.ROOT));
            if (primary == null) {
                if (hero == null) {
                    log.warn("Skipping new hero {}: role {} isn't one of the game's roles.", h.name(), h.primaryRole());
                    continue;
                }
                log.warn("Keeping {}'s role {}: Moonton's {} isn't one of the game's roles.", hero.getName(), hero.getPrimaryRole(), h.primaryRole());
                primary = hero.getPrimaryRole();
            }
            if (second != null && second.equals(primary)) second = null;
            if (h.secondaryRole() != null && !h.secondaryRole().isBlank() && second == null && !h.secondaryRole().trim().equalsIgnoreCase(primary)) {
                log.warn("Dropping {}'s second role {}: not one of the game's roles.", h.name(), h.secondaryRole());
            }
            if (hero == null) {
                hero = new CharacterEntity(MlbbModule.GAME_ID, h.name(), primary);
                added++;
            } else {
                updated++;
            }
            hero.setExternalId(h.externalId());
            hero.setPrimaryRole(primary);
            hero.setSecondaryRole(second);
            hero.setRemoteImageUrl(h.portraitUrl());
            hero.setRemoteArtUrl(h.artUrl());
            hero = characters.save(hero);
            skills.store(hero.getId(), h.skills());
            traits.store(hero.getId(), h.traits());
            relations.store(hero.getId(), h.relations());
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
