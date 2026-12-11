package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PortraitRepository extends JpaRepository<PortraitEntity, Long> {

    interface SourceRow {
        Long getCharacterId();

        String getSourceUrl();
    }

    /** Character id → the URL its stored portrait came from, without loading any bytes. */
    @Query("select p.characterId as characterId, p.sourceUrl as sourceUrl from PortraitEntity p")
    java.util.List<SourceRow> findSources();

    default Map<Long, String> sourceUrls() {
        return findSources().stream().collect(Collectors.toMap(SourceRow::getCharacterId, SourceRow::getSourceUrl));
    }
}
