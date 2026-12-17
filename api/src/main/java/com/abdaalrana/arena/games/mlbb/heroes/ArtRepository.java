package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ArtRepository extends JpaRepository<ArtEntity, Long> {

    interface SourceRow {
        Long getCharacterId();

        String getSourceUrl();
    }

    /** Character id → the URL its stored painting came from, without loading any bytes. */
    @Query("select a.characterId as characterId, a.sourceUrl as sourceUrl from ArtEntity a")
    java.util.List<SourceRow> findSources();

    default Map<Long, String> sourceUrls() {
        return findSources().stream().collect(Collectors.toMap(SourceRow::getCharacterId, SourceRow::getSourceUrl));
    }
}
