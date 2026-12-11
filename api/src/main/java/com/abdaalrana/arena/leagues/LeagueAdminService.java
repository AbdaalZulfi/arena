package com.abdaalrana.arena.leagues;

import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameModule;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CloseSeasonRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CreateLeagueRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.MemberInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.SeasonClosed;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;

/** Core admin league management: players, new leagues, closing a season. */
@Service
public class LeagueAdminService {

    private static final java.util.regex.Pattern SEASON_NAME = java.util.regex.Pattern.compile("[A-Za-z0-9 .'&-]{1,40}");

    private final LeagueAccess access;
    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;
    private final SeasonRepository seasons;
    private final UserRepository users;
    private final GameRegistry games;
    private final GameModules modules;
    private final LeagueReadService reads;
    private final EventLog events;
    private final Clock clock;

    public LeagueAdminService(LeagueAccess access, LeagueRepository leagues, LeagueMemberRepository members,
            SeasonRepository seasons, UserRepository users, GameRegistry games, GameModules modules,
            LeagueReadService reads, EventLog events, Clock clock) {
        this.access = access;
        this.leagues = leagues;
        this.members = members;
        this.seasons = seasons;
        this.users = users;
        this.games = games;
        this.modules = modules;
        this.reads = reads;
        this.events = events;
        this.clock = clock;
    }

    /**
     * Replaces the league's player list (PLAN.md 6.3). New names create players without a login (or
     * reuse a player with that name from another league); anyone missing becomes inactive, never
     * deleted, so their old matches still count.
     */
    @Transactional
    public List<MemberDto> replaceMembers(Long leagueId, List<MemberInput> input, AuthUser actor) {
        access.requireLeague(leagueId);
        requireUniqueNames(input.stream().map(MemberInput::name).toList());
        Map<Long, LeagueMember> existing = members.findByLeagueIdOrderByActiveDescSortOrderAsc(leagueId).stream()
                .collect(Collectors.toMap(LeagueMember::getUserId, Function.identity()));
        Set<Long> seen = new HashSet<>();
        for (MemberInput row : input) {
            String name = row.name().trim();
            UserAccount player;
            if (row.userId() != null) {
                player = users.findById(row.userId())
                        .orElseThrow(() -> ApiException.badRequest("UNKNOWN_PLAYER", "Unknown player."));
                if (!player.getName().equals(name)) {
                    users.findByName(name).filter(other -> !other.getId().equals(player.getId())).ifPresent(other -> {
                        throw ApiException.conflict("NAME_TAKEN", "Another player is already called " + name + ".");
                    });
                    player.setName(name);
                }
            } else {
                player = users.findByName(name).orElseGet(() -> users.save(new UserAccount(name)));
            }
            if (!seen.add(player.getId())) {
                throw ApiException.badRequest("DUPLICATE_PLAYER", player.getName() + " is in the list twice.");
            }
            LeagueMember member = existing.get(player.getId());
            if (member == null) member = new LeagueMember(leagueId, player.getId(), row.sortOrder());
            member.setSortOrder(row.sortOrder());
            member.setActive(row.active());
            members.save(member);
        }
        existing.values().stream().filter(m -> !seen.contains(m.getUserId())).forEach(m -> m.setActive(false));
        members.flush();
        users.flush();
        events.record(leagueId, actor.id(), "lists.updated", new ListsUpdated("members"));
        return reads.members(leagueId);
    }

    /** A new league with "Season 1"; the game's module sets up its own data (e.g. MLBB's wheel roles). */
    @Transactional
    public LeagueDto createLeague(CreateLeagueRequest req, AuthUser actor) {
        GameDefinition game = games.find(req.gameId())
                .orElseThrow(() -> ApiException.badRequest("UNKNOWN_GAME", "Unknown game."));
        GameModule module = modules.find(game.id())
                .orElseThrow(() -> ApiException.badRequest("GAME_NOT_PLAYABLE", game.name() + " has no module yet."));
        String name = req.name().trim();
        if (leagues.findByGameIdAndName(game.id(), name).isPresent()) {
            throw ApiException.conflict("LEAGUE_EXISTS", "There is already a " + game.shortName() + " league called " + name + ".");
        }
        League league = leagues.save(new League(game.id(), name));
        Season first = new Season(league.getId(), "Season 1", true);
        first.setStartedAt(clock.instant());
        seasons.save(first);
        module.onLeagueCreated(league);
        LeagueDto dto = LeagueReadService.toDto(league);
        events.record(null, actor.id(), "league.created", dto);
        return dto;
    }

    /**
     * Ends the current season and starts a new one in one transaction (PLAN.md 3.6). Players and
     * module data (roles, heroes) carry over; nothing is deleted.
     */
    @Transactional
    public SeasonClosed closeSeason(Long leagueId, CloseSeasonRequest req, AuthUser actor) {
        access.requireLeague(leagueId);
        if (!"CLOSE".equals(req.confirm())) {
            throw ApiException.badRequest("CONFIRM_REQUIRED", "Type CLOSE to confirm.");
        }
        String name = req.newName().trim();
        if (!SEASON_NAME.matcher(name).matches()) {
            throw ApiException.badRequest("BAD_SEASON_NAME", "Use letters, digits, spaces and .'&- only.");
        }
        Season current = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_CURRENT_SEASON", "This league has no current season."));
        if (seasons.existsByLeagueIdAndNameIgnoreCase(leagueId, name)) {
            throw ApiException.conflict("SEASON_EXISTS", "There is already a season called " + name + ".");
        }
        Instant now = clock.instant();
        current.setCurrent(false);
        current.setEndedAt(now);
        seasons.saveAndFlush(current); // free the one-current-season index before inserting the next
        Season next = new Season(leagueId, name, true);
        next.setStartedAt(now);
        seasons.saveAndFlush(next);
        SeasonClosed result = new SeasonClosed(current.getId(), LeagueReadService.toDto(next));
        events.record(leagueId, actor.id(), "season.closed", result);
        return result;
    }

    private static void requireUniqueNames(List<String> names) {
        if (names.isEmpty()) throw ApiException.badRequest("EMPTY_LIST", "The player list can't be empty.");
        Set<String> seen = new HashSet<>();
        for (String n : names) {
            if (!seen.add(n.trim().toLowerCase(Locale.ROOT))) {
                throw ApiException.badRequest("DUPLICATE_PLAYER", n.trim() + " is in the list twice.");
            }
        }
    }
}
