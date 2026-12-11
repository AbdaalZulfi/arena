package com.abdaalrana.arena.games.mlbb.roles;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LeagueRoleRepository extends JpaRepository<LeagueRole, Long> {

    List<LeagueRole> findByLeagueIdOrderBySortOrderAsc(Long leagueId);
}
