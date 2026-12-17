package com.abdaalrana.arena.games.mlbb.settings;

import java.time.Clock;

import jakarta.validation.Valid;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.ArtStyleRequest;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;

/**
 * The admin picks how the match page shows the heroes (user decision 2026-12-17): the painting under a
 * light screen of ink dots, or the painting alone. Everyone in the league sees the same; open apps refresh.
 */
@RestController
public class LeagueSettingsController {

    private final LeagueSettingsRepository settings;
    private final MlbbModule module;
    private final EventLog events;
    private final Clock clock;

    public LeagueSettingsController(LeagueSettingsRepository settings, MlbbModule module, EventLog events, Clock clock) {
        this.settings = settings;
        this.module = module;
        this.events = events;
        this.clock = clock;
    }

    @PutMapping("/v1/mlbb/leagues/{leagueId}/settings/art-style")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ArtStyleRequest setArtStyle(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId,
            @Valid @RequestBody ArtStyleRequest body) {
        module.requireLeague(leagueId);
        LeagueSettingsEntity row = settings.findById(leagueId).orElseGet(() -> new LeagueSettingsEntity(leagueId));
        row.setArtStyle(body.artStyle());
        row.setUpdatedAt(clock.instant());
        settings.save(row);
        events.record(leagueId, user.id(), "lists.updated", new ListsUpdated("settings"));
        return new ArtStyleRequest(row.getArtStyle());
    }
}
