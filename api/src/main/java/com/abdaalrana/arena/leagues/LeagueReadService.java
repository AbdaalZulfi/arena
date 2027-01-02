package com.abdaalrana.arena.leagues;

import com.abdaalrana.arena.tags.TagService;
import com.abdaalrana.arena.users.photos.PhotoService;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.accounts.GameAccount;
import com.abdaalrana.arena.accounts.GameAccountRepository;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventsLogRepository;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.games.GamesController;
import com.abdaalrana.arena.leagues.ReadDtos.GameAccountDto;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueCoreDto;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.leagues.ReadDtos.PlayerDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;

/** Core reads: leagues, their members and seasons, players. Game modules build on coreView(). */
@Service
@Transactional(readOnly = true)
public class LeagueReadService {

    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;
    private final SeasonRepository seasons;
    private final UserRepository users;
    private final GameAccountRepository gameAccounts;
    private final EventsLogRepository events;
    private final GameRegistry games;
    private final GamesController gamesController;

    private final PhotoService photos;
    private final FrameService frames;
    private final TagService tags;

    public LeagueReadService(LeagueRepository leagues, LeagueMemberRepository members, SeasonRepository seasons,
            UserRepository users, GameAccountRepository gameAccounts, EventsLogRepository events, GameRegistry games,
            GamesController gamesController, PhotoService photos, FrameService frames, TagService tags) {
        this.leagues = leagues;
        this.members = members;
        this.seasons = seasons;
        this.users = users;
        this.gameAccounts = gameAccounts;
        this.events = events;
        this.games = games;
        this.gamesController = gamesController;
        this.photos = photos;
        this.frames = frames;
        this.tags = tags;
    }

    public long version() {
        return events.version();
    }

    public List<LeagueDto> leagues() {
        return leagues.findAllByOrderByIdAsc().stream().map(LeagueReadService::toDto).toList();
    }

    public League requireLeague(Long leagueId) {
        return leagues.findById(leagueId).orElseThrow(() -> ApiException.notFound("League"));
    }

    /** The league with its game, seasons and members: the part of every bootstrap that isn't game-specific. */
    public LeagueCoreDto coreView(Long leagueId) {
        League league = requireLeague(leagueId);
        Season current = seasons.findByLeagueIdAndCurrentTrue(leagueId).orElse(null);
        var game = games.find(league.getGameId()).map(gamesController::toDto)
                .orElseThrow(() -> new IllegalStateException("No definition for game " + league.getGameId()));
        return new LeagueCoreDto(toDto(league), game, current == null ? null : toDto(current), seasonList(leagueId),
                members(leagueId), events.version());
    }

    public List<MemberDto> members(Long leagueId) {
        Map<Long, UserAccount> byId = users.findAll().stream()
                .collect(Collectors.toMap(UserAccount::getId, Function.identity()));
        Map<Long, Integer> photoVersions = photos.versions();
        Map<Long, ReadDtos.FrameDto> frameOf = frames.frames(leagueId);
        Map<Long, ReadDtos.WornTagDto> tagOf = tags.worn(leagueId);
        return members.findByLeagueIdOrderByActiveDescSortOrderAsc(leagueId).stream()
                .map(m -> new MemberDto(m.getUserId(), byId.get(m.getUserId()).getName(), m.getSortOrder(), m.isActive(),
                        photoVersions.get(m.getUserId()), frameOf.get(m.getUserId()), tagOf.get(m.getUserId())))
                .toList();
    }

    public List<SeasonDto> seasons(Long leagueId) {
        requireLeague(leagueId);
        return seasonList(leagueId);
    }

    public Season requireSeason(Long leagueId, Long seasonId) {
        return seasons.findByIdAndLeagueId(seasonId, leagueId).orElseThrow(() -> ApiException.notFound("Season"));
    }

    public List<PlayerDto> players() {
        Map<Long, List<GameAccountDto>> accounts = gameAccounts.findByStatusNot("unlinked").stream()
                .collect(Collectors.groupingBy(GameAccount::getUserId, Collectors.mapping(
                        a -> new GameAccountDto(a.getGameId(), a.getDisplayName(), a.getRank(), a.getAvatarUrl(),
                                a.getStatus()),
                        Collectors.toList())));
        return users.findAllByOrderByNameAsc().stream()
                .map(u -> new PlayerDto(u.getId(), u.getName(), u.hasLogin(), accounts.getOrDefault(u.getId(), List.of())))
                .toList();
    }

    private List<SeasonDto> seasonList(Long leagueId) {
        return seasons.findByLeagueIdOrderByStartedAtDescIdDesc(leagueId).stream().map(LeagueReadService::toDto).toList();
    }

    public static LeagueDto toDto(League l) {
        return new LeagueDto(l.getId(), l.getName(), l.getGameId());
    }

    public static SeasonDto toDto(Season s) {
        return new SeasonDto(s.getId(), s.getName(), s.isCurrent(), s.getStartedAt(), s.getEndedAt(),
                s.isCurrent() ? s.getEndsAt() : null, s.getChampionUserId());
    }
}
