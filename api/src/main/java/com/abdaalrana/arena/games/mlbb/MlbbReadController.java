package com.abdaalrana.arena.games.mlbb;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.games.mlbb.MlbbDtos.AvatarDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.BootstrapDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.LiveMatchDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.MatchDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.RoleDto;
import com.abdaalrana.arena.games.mlbb.avatars.AvatarRepository;
import com.abdaalrana.arena.games.mlbb.settings.LeagueSettingsRepository;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.matches.LiveMatches;
import com.abdaalrana.arena.games.mlbb.matches.MatchRepository;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRoleRepository;
import com.abdaalrana.arena.leagues.LeagueReadService;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueCoreDto;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.tournaments.TournamentPlay;

/** Public MLBB reads (guests included), PLAN.md 6.2. */
@RestController
@Transactional(readOnly = true)
public class MlbbReadController {

    private final MlbbModule module;
    private final LeagueReadService core;
    private final LeagueRoleRepository roles;
    private final CharacterRepository characters;
    private final MatchRepository matches;
    private final AvatarRepository avatars;
    private final LeagueSettingsRepository settings;
    private final LiveMatches live;
    private final TournamentPlay play;

    public MlbbReadController(MlbbModule module, LeagueReadService core, LeagueRoleRepository roles,
            CharacterRepository characters, MatchRepository matches, AvatarRepository avatars, LiveMatches live,
            LeagueSettingsRepository settings, TournamentPlay play) {
        this.module = module;
        this.core = core;
        this.roles = roles;
        this.characters = characters;
        this.matches = matches;
        this.avatars = avatars;
        this.settings = settings;
        this.live = live;
        this.play = play;
    }

    /** Everything an MLBB league's screens need. With ?since=&lt;version&gt; equal to the current version: 304. */
    @GetMapping("/v1/mlbb/leagues/{leagueId}/bootstrap")
    public ResponseEntity<BootstrapDto> bootstrap(@PathVariable Long leagueId, @RequestParam(required = false) Long since) {
        module.requireLeague(leagueId);
        if (since != null && since == core.version()) return ResponseEntity.status(HttpStatus.NOT_MODIFIED).build();
        LeagueCoreDto view = core.coreView(leagueId);
        List<RoleDto> roleDtos = roles.findByLeagueIdOrderBySortOrderAsc(leagueId).stream().map(RoleDto::of).toList();
        List<HeroDto> heroes = characters.findByGameIdOrderByNameAsc(MlbbModule.GAME_ID).stream().map(HeroDto::of).toList();
        List<MatchDto> matchDtos = view.season() == null ? List.of() : saved(view.season().id());
        List<Long> memberIds = view.members().stream().map(m -> m.userId()).toList();
        List<AvatarDto> faces = avatars.findByUserIdIn(memberIds).stream()
                .map(a -> new AvatarDto(a.getUserId(), a.getCharacterId())).toList();
        return ResponseEntity.ok(new BootstrapDto(view, roleDtos, heroes, matchDtos, faces, live.of(leagueId), settings.artStyle(leagueId),
                module.standingBans()));
    }

    /**
     * The matches being played right now, each with its score so far. What a screen reads when it opens
     * (or after it was away); from then on the league's event stream carries every change to them.
     */
    @GetMapping("/v1/mlbb/leagues/{leagueId}/matches/live")
    public List<LiveMatchDto> liveMatches(@PathVariable Long leagueId) {
        module.requireLeague(leagueId);
        return live.of(leagueId);
    }

    @GetMapping("/v1/mlbb/leagues/{leagueId}/seasons/{seasonId}/matches")
    public List<MatchDto> seasonMatches(@PathVariable Long leagueId, @PathVariable Long seasonId) {
        module.requireLeague(leagueId);
        Season season = core.requireSeason(leagueId, seasonId);
        return saved(season.getId());
    }

    private List<MatchDto> saved(Long seasonId) {
        Map<Long, Long> tournaments = play.tournamentsOfSeason(seasonId);
        return matches.findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(seasonId).stream()
                .map(m -> MatchDto.of(m, tournaments.get(m.getId()))).toList();
    }
}
