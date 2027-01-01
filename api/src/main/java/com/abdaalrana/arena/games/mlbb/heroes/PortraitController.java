package com.abdaalrana.arena.games.mlbb.heroes;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

import javax.imageio.ImageIO;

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
    private final CharacterRepository characters;
    private final FaceSpots faces;

    PortraitController(PortraitRepository portraits, ArtRepository art, CharacterRepository characters, FaceSpots faces) {
        this.portraits = portraits;
        this.art = art;
        this.characters = characters;
        this.faces = faces;
    }

    /**
     * The hero's 500 px painting (user decision 2026-12-17). Signed-in users only, like the portrait.
     * ink=dark or ink=light: the painting with its ink already printed on it (InkPrint.inked; dark dots
     * for the light theme, light dots for the dark one), so the phone shows one picture instead of
     * drawing the dots itself. The app keeps each version on the phone, by the hero's artAt.
     */
    @GetMapping(path = PATH + "{heroId}/art", produces = {"image/png", "image/jpeg", "image/webp"})
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> art(@PathVariable Long heroId,
            @RequestParam(name = "ink", required = false) String ink,
            // Ignored: the app sends the drawing's version (InkPrint.INKED_VERSION) so browsers holding an older drawing fetch the new one.
            @RequestParam(name = "v", required = false) Integer version,
            WebRequest request) throws IOException {
        if (ink != null && !ink.equals("dark") && !ink.equals("light")) throw ApiException.badRequest("VALIDATION", "ink is dark or light.");
        // The ETag comes from the fetch time alone, so a 304 never reads the picture.
        Instant fetchedAt = art.findFetchedAt(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        String etag = "\"a" + (ink == null ? "" : ink + InkPrint.INKED_VERSION) + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        ArtEntity a = art.findById(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        byte[] body = a.getBytes();
        String type = a.getContentType();
        if (ink != null) {
            body = InkPrint.inked(a.getBytes(), "dark".equals(ink));
            if (body == null) throw ApiException.notFound("Painting"); // a format Java can't read (WebP)
            type = MediaType.IMAGE_JPEG_VALUE;
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(type))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(body);
    }

    /**
     * The painting framed for one half of the match page (owner 2027-01-01; VersusFrame): every hero's face in the
     * same place, the painting carried on where it runs out. ink as above. Signed-in users only, like the painting.
     */
    @GetMapping(path = PATH + "{heroId}/versus", produces = MediaType.IMAGE_JPEG_VALUE)
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> versus(@PathVariable Long heroId,
            @RequestParam(name = "ink", required = false) String ink,
            // Ignored: the app sends the drawing's version, as above.
            @RequestParam(name = "v", required = false) Integer version,
            WebRequest request) throws IOException {
        if (ink != null && !ink.equals("dark") && !ink.equals("light")) throw ApiException.badRequest("VALIDATION", "ink is dark or light.");
        Instant fetchedAt = art.findFetchedAt(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        String etag = "\"v" + VersusFrame.VERSION + "-" + (ink == null ? "" : ink + InkPrint.INKED_VERSION) + "-" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        ArtEntity a = art.findById(heroId).orElseThrow(() -> ApiException.notFound("Painting"));
        BufferedImage painting = ImageIO.read(new ByteArrayInputStream(a.getBytes()));
        if (painting == null) throw ApiException.notFound("Painting"); // a format Java can't read (WebP)
        String name = characters.findById(heroId).map(CharacterEntity::getName).orElse("");
        BufferedImage framed = VersusFrame.of(painting, faces.of(name), InkPrint.INKED_SIZE);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .eTag(etag)
                .body(ink == null ? InkPrint.jpeg(framed) : InkPrint.inked(framed, "dark".equals(ink)));
    }

    @GetMapping(path = PATH + "{heroId}", produces = {"image/png", "image/jpeg", "image/webp"})
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> portrait(@PathVariable Long heroId, WebRequest request) {
        Instant fetchedAt = portraits.findFetchedAt(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
        String etag = "\"" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        PortraitEntity p = portraits.findById(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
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
        Instant fetchedAt = portraits.findFetchedAt(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
        // "c": with colours (2026-12-17); older copies without them are refetched.
        String etag = "\"pc" + fetchedAt.toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) return null;
        PortraitEntity p = portraits.findById(heroId).orElseThrow(() -> ApiException.notFound("Portrait"));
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
