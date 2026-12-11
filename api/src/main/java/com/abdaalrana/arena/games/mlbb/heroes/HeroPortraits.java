package com.abdaalrana.arena.games.mlbb.heroes;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.abdaalrana.arena.common.ArenaProperties;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/**
 * Stores hero portraits in our database (PLAN.md 10). For each hero whose Moonton portrait URL is
 * new or changed, downloads it once and saves the bytes; unchanged ones are never fetched again.
 * One failed download never stops the rest (that hero keeps its old portrait or its initials).
 */
@Service
public class HeroPortraits {

    private static final Logger log = LoggerFactory.getLogger(HeroPortraits.class);

    private final Optional<PortraitDownloader> downloader;
    private final CharacterRepository characters;
    private final PortraitRepository portraits;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final Duration gap;

    public HeroPortraits(Optional<PortraitDownloader> downloader, CharacterRepository characters, PortraitRepository portraits,
            TransactionTemplate tx, Clock clock, ArenaProperties props) {
        this.downloader = downloader;
        this.characters = characters;
        this.portraits = portraits;
        this.tx = tx;
        this.clock = clock;
        Duration configured = props.connectors().mlbbHeroes().gap();
        this.gap = configured == null ? Duration.ZERO : configured;
    }

    /** Downloads every new or changed portrait. Returns how many were stored. Call outside a transaction. */
    public int refresh() {
        if (downloader.isEmpty()) return 0;
        Map<Long, String> stored = portraits.sourceUrls();
        int saved = 0;
        boolean first = true;
        for (CharacterEntity hero : characters.findByGameIdOrderByNameAsc(MlbbModule.GAME_ID)) {
            String url = hero.getRemoteImageUrl();
            if (url == null || Objects.equals(stored.get(hero.getId()), url)) continue;
            if (!first) pause();
            first = false;
            Optional<PortraitDownloader.Image> image = downloader.get().download(url);
            if (image.isEmpty()) continue;
            tx.executeWithoutResult(s -> store(hero.getId(), url, image.get()));
            saved++;
        }
        if (saved > 0) log.info("Stored {} hero portraits.", saved);
        return saved;
    }

    private void store(Long heroId, String url, PortraitDownloader.Image image) {
        var now = clock.instant();
        PortraitEntity p = portraits.findById(heroId).orElseGet(PortraitEntity::new);
        p.setCharacterId(heroId);
        p.setContentType(image.contentType());
        p.setBytes(image.bytes());
        p.setSourceUrl(url);
        p.setFetchedAt(now);
        portraits.save(p);
        characters.findById(heroId).ifPresent(c -> {
            c.setPortraitAt(now);
            characters.save(c);
        });
    }

    private void pause() {
        if (gap.isZero() || gap.isNegative()) return;
        try {
            Thread.sleep(gap.toMillis());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
