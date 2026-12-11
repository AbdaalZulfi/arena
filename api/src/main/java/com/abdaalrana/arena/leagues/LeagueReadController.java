package com.abdaalrana.arena.leagues;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.leagues.ReadDtos.BootstrapDto;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MatchDto;
import com.abdaalrana.arena.leagues.ReadDtos.PersonDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;

/** Public reads (guests included), PLAN.md 6.2. */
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

    /** With ?since=&lt;version&gt; equal to the current version, answers 304 and no body. */
    @GetMapping("/v1/leagues/{leagueId}/bootstrap")
    public ResponseEntity<BootstrapDto> bootstrap(@PathVariable Long leagueId,
            @RequestParam(required = false) Long since) {
        if (since != null && since == service.version()) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED).build();
        }
        return ResponseEntity.ok(service.bootstrap(leagueId));
    }

    @GetMapping("/v1/leagues/{leagueId}/seasons")
    public List<SeasonDto> seasons(@PathVariable Long leagueId) {
        return service.seasons(leagueId);
    }

    @GetMapping("/v1/leagues/{leagueId}/seasons/{seasonId}/matches")
    public List<MatchDto> seasonMatches(@PathVariable Long leagueId, @PathVariable Long seasonId) {
        return service.seasonMatches(leagueId, seasonId);
    }

    @GetMapping("/v1/people")
    public List<PersonDto> people() {
        return service.people();
    }
}
