package com.abdaalrana.arena.games.mlbb.heroes;

import java.io.IOException;
import java.time.Duration;
import java.util.Base64;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroPrintDto;

/**
 * A hero's portrait from our database (PLAN.md 10). Signed-in users only, so Moonton's artwork is
 * never on a public URL; guests see initials. Cached privately on the phone; an ETag lets it check
 * for a newer one cheaply.
 */
@RestController
public class PortraitController {

    public static final String PATH = "/v1/mlbb/portraits/";

    private final PortraitRepository portraits;
    private final ArtRepository art;

    public PortraitController(PortraitRepository portraits, ArtRepository art) {
        this.portraits = portraits;
        this.art = art;
    }

    /**
     * The 500 px painting as ink, on a finer grid (ART_SIZE) with its colours (ART_COLOR_SIZE): the match
     * page prints it big (user decision 2026-12-17: "bigger portraits, faded edges, with the ink").
     */
    @GetMapping(path = PATH + "{heroId}/art/print", produces = MediaType.APPLICATION_JSON_VALUE)
    @Transactional(readOnly = true)
    public ResponseEntity<HeroPrintDto> artPrint(@PathVariable Long heroId, WebRequest request) throws IOException {
        ArtEntity a = art.findById(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        String etag = "\"ap" + a.getFetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        byte[] ink = InkPrint.of(a.getBytes(), InkPrint.ART_SIZE);
        byte[] color = InkPrint.colors(a.getBytes(), InkPrint.ART_COLOR_SIZE);
        if (ink == null || color == null) throw ApiException.notFound("Painting"); // a format Java can't read (WebP)
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(new HeroPrintDto(InkPrint.ART_SIZE, Base64.getEncoder().encodeToString(ink), InkPrint.ART_COLOR_SIZE,
                        Base64.getEncoder().encodeToString(color)));
    }

    /** The hero's 500 px painting (user decision 2026-12-17). Signed-in users only, like the portrait. */
    @GetMapping(path = PATH + "{heroId}/art", produces = {"image/png", "image/jpeg", "image/webp"})
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> art(@PathVariable Long heroId, WebRequest request) {
        ArtEntity a = art.findById(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        String etag = "\"a" + a.getFetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(a.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(a.getBytes());
    }

    @GetMapping(path = PATH + "{heroId}", produces = {"image/png", "image/jpeg", "image/webp"})
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> portrait(@PathVariable Long heroId, WebRequest request) {
        PortraitEntity p = portraits.findById(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
        String etag = "\"" + p.getFetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(p.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(p.getBytes());
    }

    /** The portrait as ink dots for the season posters (InkPrint). Signed-in users only, like the portrait. */
    @GetMapping(path = PATH + "{heroId}/print", produces = MediaType.APPLICATION_JSON_VALUE)
    @Transactional(readOnly = true)
    public ResponseEntity<HeroPrintDto> print(@PathVariable Long heroId,
            // Ignored: the app bumps it when the print's shape changes, so browsers holding an older copy fetch it again.
            @RequestParam(name = "v", required = false) Integer version,
            WebRequest request) throws IOException {
        PortraitEntity p = portraits.findById(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
        // "c": with colours (2026-12-17); older copies without them are refetched.
        String etag = "\"pc" + p.getFetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        byte[] ink = InkPrint.of(p.getBytes());
        byte[] color = InkPrint.colors(p.getBytes());
        if (ink == null) throw ApiException.notFound("Portrait"); // a format Java can't read (WebP)
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(new HeroPrintDto(InkPrint.SIZE, Base64.getEncoder().encodeToString(ink), InkPrint.COLOR_SIZE,
                        Base64.getEncoder().encodeToString(color)));
    }
}
