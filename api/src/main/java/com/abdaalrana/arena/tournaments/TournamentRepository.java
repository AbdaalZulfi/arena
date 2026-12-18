package com.abdaalrana.arena.tournaments;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TournamentRepository extends JpaRepository<Tournament, Long> {

    List<Tournament> findTop50ByLeagueIdOrderByIdDesc(Long leagueId);

    Optional<Tournament> findByIdAndLeagueId(Long id, Long leagueId);

    /** The tournament, row-locked: serialises joins, starts, crowning and cancelling. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Tournament t where t.id = :id and t.leagueId = :leagueId")
    Optional<Tournament> lock(@Param("id") Long id, @Param("leagueId") Long leagueId);

    /** A tournament is announced or live. Challenges don't count: one runs beside whatever is open. */
    @Query("select count(t) > 0 from Tournament t where t.leagueId = :leagueId and t.status in ('announced', 'live') and t.format <> 'challenge'")
    boolean hasOpen(@Param("leagueId") Long leagueId);
}
