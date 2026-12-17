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

    public PortraitController(PortraitRepository portraits) {
        this.portraits = portraits;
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
    public ResponseEntity<HeroPrintDto> print(@PathVariable Long heroId, WebRequest request) throws IOException {
        PortraitEntity p = portraits.findById(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
        String etag = "\"p" + p.getFetchedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        byte[] ink = InkPrint.of(p.getBytes());
        if (ink == null) throw ApiException.notFound("Portrait"); // a format Java can't read (WebP)
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(new HeroPrintDto(InkPrint.SIZE, Base64.getEncoder().encodeToString(ink)));
    }
}
