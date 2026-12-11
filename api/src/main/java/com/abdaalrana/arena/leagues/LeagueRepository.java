package com.abdaalrana.arena.leagues;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LeagueRepository extends JpaRepository<League, Long> {

    Optional<League> findByGameIdAndName(String gameId, String name);

    List<League> findAllByOrderByIdAsc();
}
