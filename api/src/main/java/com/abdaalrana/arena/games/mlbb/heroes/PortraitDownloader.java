package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.Optional;

/** Fetches one portrait image. Empty when the URL isn't allowed or the answer isn't a small image. */
public interface PortraitDownloader {

    Optional<Image> download(String url);

    record Image(String contentType, byte[] bytes) {
    }
}
