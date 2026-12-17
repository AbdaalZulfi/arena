package com.abdaalrana.arena.games.mlbb.settings;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LeagueSettingsRepository extends JpaRepository<LeagueSettingsEntity, Long> {

    /** The league's art style, the default when it has no settings yet. */
    default String artStyle(Long leagueId) {
        return findById(leagueId).map(LeagueSettingsEntity::getArtStyle).orElse(LeagueSettingsEntity.INK);
    }
}
