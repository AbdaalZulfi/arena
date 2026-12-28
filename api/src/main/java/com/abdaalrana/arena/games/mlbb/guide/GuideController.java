package com.abdaalrana.arena.games.mlbb.guide;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.Kind;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideCounterDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideCounterKind;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideGameTextDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideKind;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideRelationDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideRelationKind;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideSpellDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideHeroDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideSkillDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideThingDto;
import com.abdaalrana.arena.games.mlbb.heroes.HeroRelations;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSkills;
import com.abdaalrana.arena.games.mlbb.heroes.HeroStats;
import com.abdaalrana.arena.games.mlbb.heroes.HeroTraits;

/**
 * The guide (owner 2026-12-24): every hero's skills as the game words them, what the game says the hero is
 * like (owner 2026-12-25), and our catalogue of items, emblems and talents with which item answers which
 * kind of enemy, in one read the app keeps; plus the skill, item and talent icons. Signed-in users
 * only, like hero portraits: the text and the pictures are the game's (PLAN.md 10). The app's own rules
 * work out what fits whom; nothing here is per-player.
 */
@RestController
public class GuideController {

    public static final String PATH = "/v1/mlbb/guide";

    private final HeroSkills skills;
    private final HeroTraits traits;
    private final GuideCatalogue catalogue;
    private final GuideIcons icons;
    private final GameTexts texts;
    private final HeroRelations relations;
    private final HeroStats stats;

    public GuideController(HeroSkills skills, HeroTraits traits, GuideCatalogue catalogue, GuideIcons icons, GameTexts texts,
            HeroRelations relations, HeroStats stats) {
        this.stats = stats;
        this.texts = texts;
        this.relations = relations;
        this.skills = skills;
        this.traits = traits;
        this.catalogue = catalogue;
        this.icons = icons;
    }

    @GetMapping(PATH)
    public ResponseEntity<GuideDto> guide(WebRequest request) {
        Map<String, Instant> iconAt = new TreeMap<>(icons.fetchedAt());
        StringBuilder version = new StringBuilder(catalogue.version()).append('|').append(skills.version()).append('|').append(traits.version())
                .append('|').append(texts.version()).append('|').append(relations.version()).append('|').append(stats.version());
        iconAt.forEach((key, at) -> version.append('|').append(key).append('@').append(at.toEpochMilli()));
        String etag = "\"" + Integer.toHexString(version.toString().hashCode()) + "-" + version.length() + "\"";
        CacheControl cache = CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate();
        if (request.checkNotModified(etag)) return ResponseEntity.status(304).cacheControl(cache).eTag(etag).build();

        Map<Long, List<GuideSkillDto>> byHero = new LinkedHashMap<>();
        for (HeroSkills.Skill s : skills.all()) {
            byHero.computeIfAbsent(s.heroId(), id -> new ArrayList<>())
                    .add(new GuideSkillDto(s.slot(), s.name(), s.cooldown(), s.description(), s.iconAt()));
        }
        Map<Long, HeroTraits.Traits> like = traits.all();
        Map<Long, List<HeroRelations.Relation>> against = relations.all();
        Map<Long, HeroStats.Stats> ranked = stats.all();
        List<GuideHeroDto> heroes = byHero.entrySet().stream().map(e -> {
            HeroTraits.Traits t = like.get(e.getKey());
            List<GuideRelationDto> lists = against.getOrDefault(e.getKey(), List.of()).stream()
                    .map(r -> new GuideRelationDto(GuideRelationKind.valueOf(r.kind().name()), r.text(), r.heroIds())).toList();
            HeroStats.Stats s = ranked.get(e.getKey());
            List<GuideCounterDto> counters = new ArrayList<>();
            if (s != null) {
                for (HeroStats.Counter c : s.counteredBy()) counters.add(new GuideCounterDto(GuideCounterKind.COUNTERED_BY, c.heroId(), c.edge()));
                for (HeroStats.Counter c : s.strongAgainst()) counters.add(new GuideCounterDto(GuideCounterKind.STRONG, c.heroId(), c.edge()));
            }
            return new GuideHeroDto(e.getKey(), e.getValue(), t == null ? List.of() : t.specialities(), t == null ? null : t.durability(), lists,
                    s == null ? null : s.winRate(), counters);
        }).toList();
        // The game's own words, found by name: "Haas' Claws" is ours and theirs alike once the punctuation is gone.
        Map<String, GuideGameTextDto> game = new HashMap<>();
        List<GuideSpellDto> spells = new ArrayList<>();
        for (GameTexts.Text t : texts.all()) {
            if (t.kind() == Kind.SPELL) spells.add(new GuideSpellDto(t.name(), t.text()));
            // The game calls the first emblem set "All"; in its own menus, and in our list, it is Common.
            else if (t.kind() == Kind.EMBLEM && plain(t.name()).equals("all")) game.put(Kind.EMBLEM + ":common", new GuideGameTextDto(t.stats(), t.text()));
            else game.put(t.kind() + ":" + plain(t.name()), new GuideGameTextDto(t.stats(), t.text()));
        }
        List<GuideThingDto> things = catalogue.things().stream()
                .map(t -> new GuideThingDto(t.key(), t.name(), t.kind(), t.category(), t.price(), t.text(), t.stats(), t.tags(), iconAt.get(t.key()),
                        game.get((t.kind() == GuideKind.ITEM ? Kind.ITEM : t.kind() == GuideKind.EMBLEM ? Kind.EMBLEM : Kind.TALENT) + ":" + plain(t.name())),
                        t.settled()))
                .toList();
        return ResponseEntity.ok().cacheControl(cache).eTag(etag).body(new GuideDto(heroes, things, catalogue.pairs(), catalogue.answers(), spells));
    }

    @GetMapping(path = PATH + "/skill-icons/{heroId}/{slot}", produces = {"image/png", "image/jpeg", "image/webp"})
    public ResponseEntity<byte[]> skillIcon(@PathVariable long heroId, @PathVariable int slot, WebRequest request) {
        Instant fetchedAt = skills.findIconFetchedAt(heroId, slot).orElseThrow(() -> ApiException.notFound("Skill icon"));
        String etag = "\"" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        HeroSkills.Icon icon = skills.findIcon(heroId, slot).orElseThrow(() -> ApiException.notFound("Skill icon"));
        return picture(icon.contentType(), icon.bytes(), etag);
    }

    @GetMapping(path = PATH + "/icons/{key}", produces = {"image/png", "image/jpeg", "image/webp"})
    public ResponseEntity<byte[]> icon(@PathVariable String key, WebRequest request) {
        Instant fetchedAt = icons.findFetchedAt(key).orElseThrow(() -> ApiException.notFound("Guide icon"));
        String etag = "\"" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        GuideIcons.Icon icon = icons.find(key).orElseThrow(() -> ApiException.notFound("Guide icon"));
        return picture(icon.contentType(), icon.bytes(), etag);
    }

    private static String plain(String name) {
        return name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static ResponseEntity<byte[]> picture(String contentType, byte[] bytes, String etag) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(bytes);
    }
}
