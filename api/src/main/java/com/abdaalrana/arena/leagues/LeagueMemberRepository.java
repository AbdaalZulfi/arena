package com.abdaalrana.arena.leagues;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LeagueMemberRepository extends JpaRepository<LeagueMember, LeagueMember.Key> {

    List<LeagueMember> findByLeagueIdOrderBySortOrderAsc(Long leagueId);

    boolean existsByLeagueIdAndPersonIdAndActiveTrue(Long leagueId, Long personId);
}
