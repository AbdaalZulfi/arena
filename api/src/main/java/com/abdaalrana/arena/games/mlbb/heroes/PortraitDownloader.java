package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.Optional;

/** Fetches one portrait image. Empty when the URL isn't allowed or the answer isn't a small image. */
public interface PortraitDownloader {

    Optional<Image> download(String url);

    /**
     * The same with another size limit: a few of Moonton's skill icons are over a megabyte as it sends them,
     * and are made small before they are stored (IconShrink).
     */
    default Optional<Image> download(String url, int maxBytes) {
        return download(url);
    }

    record Image(String contentType, byte[] bytes) {
    }
}
