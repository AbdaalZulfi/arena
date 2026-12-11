package com.abdaalrana.arena.leagues;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MatchRepository extends JpaRepository<Match, Long> {

    List<Match> findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(Long seasonId);

    long countBySeasonId(Long seasonId);
}
