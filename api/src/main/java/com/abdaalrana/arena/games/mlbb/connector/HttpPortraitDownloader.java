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
 * changed or hostile URL in Moonton's data can't make our server fetch anything else.
 */
@Component
@ConditionalOnExpression("!'${arena.connectors.mlbb-heroes.portrait-hosts:}'.isBlank()")
class HttpPortraitDownloader implements PortraitDownloader {

    private static final Logger log = LoggerFactory.getLogger(HttpPortraitDownloader.class);
    static final int MAX_BYTES = 1024 * 1024;
    static final Set<String> TYPES = Set.of("image/png", "image/jpeg", "image/webp");

    private final RestClient http = MlbbHttp.client();
    private final Set<String> hosts;

    HttpPortraitDownloader(ArenaProperties props) {
        List<String> configured = props.connectors().mlbbHeroes().portraitHosts();
        this.hosts = Set.copyOf(configured.stream().map(h -> h.trim().toLowerCase(Locale.ROOT)).filter(h -> !h.isEmpty()).toList());
    }

    @Override
    public Optional<Image> download(String url) {
        if (!allowed(url, hosts)) {
            log.info("Portrait URL not on an allowed host, skipped: {}", url);
            return Optional.empty();
        }
        try {
            ResponseEntity<byte[]> answer = http.get().uri(URI.create(url)).accept(MediaType.IMAGE_PNG, MediaType.IMAGE_JPEG,
                    MediaType.parseMediaType("image/webp")).retrieve().toEntity(byte[].class);
            MediaType type = answer.getHeaders().getContentType();
            byte[] bytes = answer.getBody();
            String kind = type == null ? null : (type.getType() + "/" + type.getSubtype()).toLowerCase(Locale.ROOT);
            if (bytes == null || bytes.length == 0 || bytes.length > MAX_BYTES || kind == null || !TYPES.contains(kind)) {
                log.info("Portrait at {} isn't a small PNG/JPEG/WebP, skipped.", url);
                return Optional.empty();
            }
            return Optional.of(new Image(kind, bytes));
        } catch (RuntimeException e) {
            log.info("Portrait download failed for {}: {}", url, e.getMessage());
            return Optional.empty();
        }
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
