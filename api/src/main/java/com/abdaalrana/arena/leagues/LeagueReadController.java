package com.abdaalrana.arena.leagues;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.leagues.ReadDtos.LeagueCoreDto;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.PlayerDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;

/**
 * Core public reads (guests included), PLAN.md 6.2. Game-specific data (matches, heroes, wheel
 * roles) comes from the league's game module, e.g. GET /v1/mlbb/leagues/{id}/bootstrap.
 */
@RestController
public class LeagueReadController {

    private final LeagueReadService service;

    public LeagueReadController(LeagueReadService service) {
        this.service = service;
    }

    @GetMapping("/v1/leagues")
    public List<LeagueDto> leagues() {
        return service.leagues();
    }

    @GetMapping("/v1/leagues/{leagueId}")
    public LeagueCoreDto league(@PathVariable Long leagueId) {
        return service.coreView(leagueId);
    }

    @GetMapping("/v1/leagues/{leagueId}/seasons")
    public List<SeasonDto> seasons(@PathVariable Long leagueId) {
        return service.seasons(leagueId);
    }

    @GetMapping("/v1/players")
    public List<PlayerDto> players() {
        return service.players();
    }
}
