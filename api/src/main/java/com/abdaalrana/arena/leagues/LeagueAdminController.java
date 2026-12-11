package com.abdaalrana.arena.leagues;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CloseSeasonRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CreateLeagueRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.MemberInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.RoleInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.SeasonClosed;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.leagues.ReadDtos.RoleDto;

/** Admin-only league writes (PLAN.md 3.1, 6.3). */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class LeagueAdminController {

    private final LeagueAdminService service;

    public LeagueAdminController(LeagueAdminService service) {
        this.service = service;
    }

    @PutMapping("/v1/leagues/{leagueId}/members")
    public List<MemberDto> replaceMembers(@PathVariable Long leagueId, @RequestBody List<@Valid MemberInput> body,
            @AuthenticationPrincipal AuthUser user) {
        return service.replaceMembers(leagueId, body, user);
    }

    @PutMapping("/v1/leagues/{leagueId}/roles")
    public List<RoleDto> replaceRoles(@PathVariable Long leagueId, @RequestBody List<@Valid RoleInput> body,
            @AuthenticationPrincipal AuthUser user) {
        return service.replaceRoles(leagueId, body, user);
    }

    @PostMapping("/v1/leagues")
    @ResponseStatus(HttpStatus.CREATED)
    public LeagueDto createLeague(@Valid @RequestBody CreateLeagueRequest body, @AuthenticationPrincipal AuthUser user) {
        return service.createLeague(body, user);
    }

    @PostMapping("/v1/leagues/{leagueId}/seasons/close")
    public SeasonClosed closeSeason(@PathVariable Long leagueId, @Valid @RequestBody CloseSeasonRequest body,
            @AuthenticationPrincipal AuthUser user) {
        return service.closeSeason(leagueId, body, user);
    }
}
