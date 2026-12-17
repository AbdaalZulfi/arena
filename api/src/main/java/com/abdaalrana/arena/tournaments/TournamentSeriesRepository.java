package com.abdaalrana.arena.tournaments;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TournamentSeriesRepository extends JpaRepository<TournamentSeries, Long> {

    List<TournamentSeries> findByTournamentIdOrderByRoundAscSlotAsc(Long tournamentId);

    List<TournamentSeries> findByTournamentIdInOrderByTournamentIdAscRoundAscSlotAsc(Collection<Long> tournamentIds);
}
