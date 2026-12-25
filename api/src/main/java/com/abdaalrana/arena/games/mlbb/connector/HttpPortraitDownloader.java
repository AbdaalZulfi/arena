package com.abdaalrana.arena.games.mlbb.connector;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.heroes.PortraitDownloader;

/**
 * Downloads one hero portrait for our database (PLAN.md 10). Only https URLs on the configured
 * portrait hosts (MLBB_PORTRAIT_HOSTS), no redirects, and only PNG / JPEG / WebP up to 1 MB, so a
 * changed or hostile URL in Moonton's data can't make our server fetch anything else. The type is read
 * from the file's first bytes, not the Content-Type header: most 500 px paintings come with an empty one
 * (found 2026-12-17), and a header can't pass off anything else as a picture.
 */
@Component
@ConditionalOnExpression("!'${arena.connectors.mlbb-heroes.portrait-hosts:}'.isBlank()")
class HttpPortraitDownloader implements PortraitDownloader {

    private static final Logger log = LoggerFactory.getLogger(HttpPortraitDownloader.class);
    static final int MAX_BYTES = 1024 * 1024;

    private final RestClient http = MlbbHttp.client();
    private final Set<String> hosts;

    HttpPortraitDownloader(ArenaProperties props) {
        List<String> configured = props.connectors().mlbbHeroes().portraitHosts();
        this.hosts = Set.copyOf(configured.stream().map(h -> h.trim().toLowerCase(Locale.ROOT)).filter(h -> !h.isEmpty()).toList());
    }

    @Override
    public Optional<Image> download(String url) {
        return download(url, MAX_BYTES);
    }

    @Override
    public Optional<Image> download(String url, int maxBytes) {
        if (!allowed(url, hosts)) {
            log.info("Portrait URL not on an allowed host, skipped: {}", url);
            return Optional.empty();
        }
        try {
            ResponseEntity<byte[]> answer = http.get().uri(URI.create(url)).accept(MediaType.IMAGE_PNG, MediaType.IMAGE_JPEG,
                    MediaType.parseMediaType("image/webp")).retrieve().toEntity(byte[].class);
            byte[] bytes = answer.getBody();
            String kind = bytes == null || bytes.length > maxBytes ? null : sniff(bytes);
            if (kind == null) {
                log.info("Portrait at {} isn't a small PNG/JPEG/WebP, skipped.", url);
                return Optional.empty();
            }
            return Optional.of(new Image(kind, bytes));
        } catch (RuntimeException e) {
            log.info("Portrait download failed for {}: {}", url, e.getMessage());
            return Optional.empty();
        }
    }

    /** The picture type from the file's first bytes, or null for anything that isn't a PNG, JPEG or WebP. */
    static String sniff(byte[] b) {
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) return "image/png";
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        return null;
    }

    static boolean allowed(String url, Set<String> hosts) {
        if (url == null) return false;
        try {
            URI uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && hosts.contains(uri.getHost().toLowerCase(Locale.ROOT)) && uri.getUserInfo() == null
                    && (uri.getPort() == -1 || uri.getPort() == 443);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
