package com.abdaalrana.arena.leagues;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LeagueMemberRepository extends JpaRepository<LeagueMember, LeagueMember.Key> {

    /** Active players first (in list order), then former players. */
    List<LeagueMember> findByLeagueIdOrderByActiveDescSortOrderAsc(Long leagueId);

    /** Every league the player is or was in. */
    List<LeagueMember> findByUserId(Long userId);

    boolean existsByLeagueIdAndUserIdAndActiveTrue(Long leagueId, Long userId);
}
