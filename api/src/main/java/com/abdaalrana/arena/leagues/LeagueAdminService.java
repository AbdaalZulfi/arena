package com.abdaalrana.arena.leagues;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameModule;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CreateLeagueRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.MemberInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.SeasonClosed;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.SeasonEndRequest;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;

/** Core admin league management: players, new leagues, when the season ends. */
@Service
public class LeagueAdminService {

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
    /** The league's time zone: whose midnight a season ends at. */
    private final ZoneId zone;

    public LeagueAdminService(LeagueAccess access, LeagueRepository leagues, LeagueMemberRepository members,
            SeasonRepository seasons, UserRepository users, GameRegistry games, GameModules modules,
            LeagueReadService reads, EventLog events, Clock clock,
            @Value("${arena.seasons.zone:Asia/Riyadh}") String zone) {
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
        this.zone = ZoneId.of(zone);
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
        first.setEndsAt(seasonEnd(clock.instant()));
        seasons.save(first);
        module.onLeagueCreated(league);
        LeagueDto dto = LeagueReadService.toDto(league);
        events.record(null, actor.id(), "league.created", dto);
        return dto;
    }

    /**
     * Closes the current season (already locked) and starts the next, in the caller's transaction
     * (PLAN.md 3.6). Players and module data (roles, heroes) carry over; nothing is deleted.
     */
    void roll(League league, Season current, String name, Instant nextEndsAt) {
        Long leagueId = league.getId();
        Instant now = clock.instant();
        current.setCurrent(false);
        current.setEndedAt(now);
        current.setChampionUserId(modules.find(league.getGameId()).flatMap(m -> m.seasonChampion(current.getId())).orElse(null));
        seasons.saveAndFlush(current); // free the one-current-season index before inserting the next
        Season next = new Season(leagueId, name, true);
        next.setStartedAt(now);
        next.setEndsAt(nextEndsAt);
        seasons.saveAndFlush(next);
        events.record(leagueId, null, "season.closed", new SeasonClosed(current.getId(), LeagueReadService.toDto(next)));
    }

    static final Duration LONGEST_SEASON = Duration.ofDays(366);
    /** A corrected end is at least a day away, so nobody's season stops without warning. */
    static final Duration SHORTEST_NOTICE = Duration.ofDays(1);

    /** Corrects when the current season ends (the game announces its real date late). */
    @Transactional
    public SeasonDto setSeasonEnd(Long leagueId, SeasonEndRequest req, AuthUser actor) {
        access.requireLeague(leagueId);
        Season current = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_CURRENT_SEASON", "This league has no current season."));
        Instant now = clock.instant();
        if (req.endsAt().isBefore(now.plus(SHORTEST_NOTICE)) || req.endsAt().isAfter(now.plus(LONGEST_SEASON))) {
            throw ApiException.badRequest("BAD_SEASON_END", "Pick a date from tomorrow up to a year from now.");
        }
        current.setEndsAt(req.endsAt());
        current.setEndNoticeAt(null);
        seasons.saveAndFlush(current);
        SeasonDto dto = LeagueReadService.toDto(current);
        events.record(leagueId, actor.id(), "season.updated", dto);
        return dto;
    }

    /** When a season starting at that moment ends: a calendar month in the league's time zone (PLAN.md 3.6). */
    Instant seasonEnd(Instant from) {
        return SeasonCalendar.endAfter(from, zone);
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
