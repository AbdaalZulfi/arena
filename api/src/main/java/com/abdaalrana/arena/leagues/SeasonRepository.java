package com.abdaalrana.arena.leagues;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SeasonRepository extends JpaRepository<Season, Long> {

    Optional<Season> findByLeagueIdAndCurrentTrue(Long leagueId);

    Optional<Season> findByIdAndLeagueId(Long id, Long leagueId);

    List<Season> findByLeagueIdOrderByStartedAtDescIdDesc(Long leagueId);

    boolean existsByLeagueIdAndName(Long leagueId, String name);
}
