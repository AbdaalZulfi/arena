package com.abdaalrana.arena.leagues;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SeasonRepository extends JpaRepository<Season, Long> {

    Optional<Season> findByLeagueIdAndCurrentTrue(Long leagueId);

    /**
     * The current season, row-locked for the rest of the transaction. Serialises match saves (match
     * numbering), undo and season close for one league (PLAN.md 5.2).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Season s where s.leagueId = :leagueId and s.current = true")
    Optional<Season> lockCurrent(@Param("leagueId") Long leagueId);

    Optional<Season> findByIdAndLeagueId(Long id, Long leagueId);

    List<Season> findByLeagueIdOrderByStartedAtDescIdDesc(Long leagueId);

    boolean existsByLeagueIdAndNameIgnoreCase(Long leagueId, String name);
}
