package com.abdaalrana.arena.games.mlbb.heroes;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

    /** When the stored painting was fetched (its ETag), without loading its bytes. */
    @Query("select a.fetchedAt from ArtEntity a where a.characterId = :id")
    Optional<Instant> findFetchedAt(@Param("id") Long id);
}
