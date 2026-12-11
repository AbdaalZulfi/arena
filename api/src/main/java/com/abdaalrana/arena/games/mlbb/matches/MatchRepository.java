package com.abdaalrana.arena.games.mlbb.matches;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MatchRepository extends JpaRepository<Match, Long> {

    List<Match> findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(Long seasonId);

    long countBySeasonId(Long seasonId);

    Optional<Match> findByIdempotencyKey(UUID key);

    Optional<Match> findByIdAndLeagueIdAndDeletedAtIsNull(Long id, Long leagueId);

    boolean existsByLeagueIdAndExternalRefAndDeletedAtIsNull(Long leagueId, String externalRef);

    /** Highest number used in the season, soft-deleted rows included (PLAN.md 5.2). */
    @Query("select coalesce(max(m.matchNo), 0) from Match m where m.seasonId = :seasonId")
    int maxMatchNo(@Param("seasonId") Long seasonId);

    @Query("select count(m) > 0 from Match m where m.leagueId = :leagueId and m.role = :role")
    boolean existsByLeagueIdAndRole(@Param("leagueId") Long leagueId, @Param("role") String role);

    /** Keeps past matches in step when an admin renames a wheel role. */
    @Modifying
    @Query("update Match m set m.role = :newName where m.leagueId = :leagueId and m.role = :oldName")
    int renameRole(@Param("leagueId") Long leagueId, @Param("oldName") String oldName, @Param("newName") String newName);
}
