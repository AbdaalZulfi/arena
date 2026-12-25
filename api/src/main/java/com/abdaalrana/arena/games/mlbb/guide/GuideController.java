package com.abdaalrana.arena.games.mlbb.guide;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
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
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideHeroDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideSkillDto;
import com.abdaalrana.arena.games.mlbb.guide.GuideDtos.GuideThingDto;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSkills;

/**
 * The guide (owner 2026-12-24): every hero's skills as the game words them, and our catalogue of items,
 * emblems and talents, in one read the app keeps; plus the skill, item and talent icons. Signed-in users
 * only, like hero portraits: the text and the pictures are the game's (PLAN.md 10). The app's own rules
 * work out what fits whom; nothing here is per-player.
 */
@RestController
public class GuideController {

    public static final String PATH = "/v1/mlbb/guide";

    private final HeroSkills skills;
    private final GuideCatalogue catalogue;
    private final GuideIcons icons;

    public GuideController(HeroSkills skills, GuideCatalogue catalogue, GuideIcons icons) {
        this.skills = skills;
        this.catalogue = catalogue;
        this.icons = icons;
    }

    @GetMapping(PATH)
    public ResponseEntity<GuideDto> guide(WebRequest request) {
        Map<String, Instant> iconAt = new TreeMap<>(icons.fetchedAt());
        StringBuilder version = new StringBuilder(catalogue.version()).append('|').append(skills.version());
        iconAt.forEach((key, at) -> version.append('|').append(key).append('@').append(at.toEpochMilli()));
        String etag = "\"" + Integer.toHexString(version.toString().hashCode()) + "-" + version.length() + "\"";
        CacheControl cache = CacheControl.maxAge(Duration.ofMinutes(5)).cachePrivate();
        if (request.checkNotModified(etag)) return ResponseEntity.status(304).cacheControl(cache).eTag(etag).build();

        Map<Long, List<GuideSkillDto>> byHero = new LinkedHashMap<>();
        for (HeroSkills.Skill s : skills.all()) {
            byHero.computeIfAbsent(s.heroId(), id -> new ArrayList<>())
                    .add(new GuideSkillDto(s.slot(), s.name(), s.cooldown(), s.description(), s.iconAt()));
        }
        List<GuideHeroDto> heroes = byHero.entrySet().stream().map(e -> new GuideHeroDto(e.getKey(), e.getValue())).toList();
        List<GuideThingDto> things = catalogue.things().stream()
                .map(t -> new GuideThingDto(t.key(), t.name(), t.kind(), t.category(), t.price(), t.text(), t.stats(), t.tags(), iconAt.get(t.key())))
                .toList();
        return ResponseEntity.ok().cacheControl(cache).eTag(etag).body(new GuideDto(heroes, things, catalogue.pairs()));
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

    private static ResponseEntity<byte[]> picture(String contentType, byte[] bytes, String etag) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(bytes);
    }
}
