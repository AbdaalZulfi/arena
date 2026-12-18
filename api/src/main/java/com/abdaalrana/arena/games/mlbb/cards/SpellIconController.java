package com.abdaalrana.arena.games.mlbb.cards;

import java.time.Duration;
import java.time.Instant;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import com.abdaalrana.arena.common.ApiException;

/**
 * A battle spell's icon from our database. Signed-in users only, like hero portraits: it's the game's
 * artwork (PLAN.md 10).
 */
@RestController
public class SpellIconController {

    public static final String PATH = "/v1/mlbb/spell-icons/";

    private final SpellIcons icons;

    public SpellIconController(SpellIcons icons) {
        this.icons = icons;
    }

    @GetMapping(path = PATH + "{name}", produces = {"image/png", "image/jpeg", "image/webp"})
    public ResponseEntity<byte[]> icon(@PathVariable String name, WebRequest request) {
        Instant fetchedAt = icons.findFetchedAt(name).orElseThrow(() -> ApiException.notFound("Spell icon"));
        String etag = "\"" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        SpellIcons.Icon icon = icons.find(name).orElseThrow(() -> ApiException.notFound("Spell icon"));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(icon.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(icon.bytes());
    }
}
