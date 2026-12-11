package com.abdaalrana.arena.leagues;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.MediaUrls;
import com.abdaalrana.arena.games.CharacterEntity;
import com.abdaalrana.arena.games.CharacterRepository;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.games.GamesController;
import com.abdaalrana.arena.leagues.ReadDtos.BootstrapDto;
import com.abdaalrana.arena.leagues.ReadDtos.CharacterDto;
import com.abdaalrana.arena.leagues.ReadDtos.GameAccountDto;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MatchDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.leagues.ReadDtos.PersonDto;
import com.abdaalrana.arena.leagues.ReadDtos.RoleDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;
import com.abdaalrana.arena.people.GameAccount;
import com.abdaalrana.arena.people.GameAccountRepository;
import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;

@Service
@Transactional(readOnly = true)
public class LeagueReadService {

    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;
    private final LeagueRoleRepository roles;
    private final SeasonRepository seasons;
    private final MatchRepository matches;
    private final CharacterRepository characters;
    private final PersonRepository people;
    private final GameAccountRepository gameAccounts;
    private final EventsLogRepository events;
    private final GameRegistry games;
    private final GamesController gamesController;
    private final MediaUrls media;

    public LeagueReadService(LeagueRepository leagues, LeagueMemberRepository members, LeagueRoleRepository roles,
            SeasonRepository seasons, MatchRepository matches, CharacterRepository characters, PersonRepository people,
            GameAccountRepository gameAccounts, EventsLogRepository events, GameRegistry games,
            GamesController gamesController, MediaUrls media) {
        this.leagues = leagues;
        this.members = members;
        this.roles = roles;
        this.seasons = seasons;
        this.matches = matches;
        this.characters = characters;
        this.people = people;
        this.gameAccounts = gameAccounts;
        this.events = events;
        this.games = games;
        this.gamesController = gamesController;
        this.media = media;
    }

    public long version() {
        return events.version();
    }

    public List<LeagueDto> leagues() {
        return leagues.findAllByOrderByIdAsc().stream().map(LeagueReadService::toDto).toList();
    }

    public BootstrapDto bootstrap(Long leagueId) {
        League league = league(leagueId);
        Season current = seasons.findByLeagueIdAndCurrentTrue(leagueId).orElse(null);
        Map<Long, Person> peopleById = people.findAll().stream()
                .collect(Collectors.toMap(Person::getId, Function.identity()));
        List<MemberDto> memberDtos = members.findByLeagueIdOrderByActiveDescSortOrderAsc(leagueId).stream()
                .map(m -> {
                    Person p = peopleById.get(m.getPersonId());
                    return new MemberDto(m.getPersonId(), p.getName(), media.upload(p.getPhotoPath()), m.getSortOrder(),
                            m.isActive());
                })
                .toList();
        List<RoleDto> roleDtos = roles.findByLeagueIdOrderBySortOrderAsc(leagueId).stream()
                .map(r -> new RoleDto(r.getId(), r.getName(), r.getSortOrder(), r.isActive(), r.getColor(), r.getIcon()))
                .toList();
        List<CharacterDto> characterDtos = characters.findByGameIdOrderByNameAsc(league.getGameId()).stream()
                .map(this::toDto)
                .toList();
        List<MatchDto> matchDtos = current == null ? List.of() : liveMatches(current.getId());
        var game = games.find(league.getGameId()).map(gamesController::toDto)
                .orElseThrow(() -> new IllegalStateException("No definition for game " + league.getGameId()));
        return new BootstrapDto(toDto(league), game, current == null ? null : toDto(current), seasons(leagueId),
                memberDtos, roleDtos, characterDtos, matchDtos, events.version());
    }

    public List<SeasonDto> seasons(Long leagueId) {
        league(leagueId);
        return seasons.findByLeagueIdOrderByStartedAtDescIdDesc(leagueId).stream().map(LeagueReadService::toDto).toList();
    }

    public List<MatchDto> seasonMatches(Long leagueId, Long seasonId) {
        Season season = seasons.findByIdAndLeagueId(seasonId, leagueId).orElseThrow(() -> ApiException.notFound("Season"));
        return liveMatches(season.getId());
    }

    public List<PersonDto> people() {
        Map<Long, List<GameAccountDto>> accounts = gameAccounts.findByStatusNot("unlinked").stream()
                .collect(Collectors.groupingBy(GameAccount::getPersonId, Collectors.mapping(
                        a -> new GameAccountDto(a.getGameId(), a.getDisplayName(), a.getRank(), a.getAvatarUrl(),
                                a.getStatus()),
                        Collectors.toList())));
        return people.findAll().stream()
                .sorted((a, b) -> a.getName().compareToIgnoreCase(b.getName()))
                .map(p -> new PersonDto(p.getId(), p.getName(), media.upload(p.getPhotoPath()),
                        accounts.getOrDefault(p.getId(), List.of())))
                .toList();
    }

    private League league(Long id) {
        return leagues.findById(id).orElseThrow(() -> ApiException.notFound("League"));
    }

    private List<MatchDto> liveMatches(Long seasonId) {
        return matches.findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(seasonId).stream()
                .map(LeagueReadService::toDto)
                .toList();
    }

    private CharacterDto toDto(CharacterEntity c) {
        return new CharacterDto(c.getId(), c.getName(), c.getPrimaryRole(), media.upload(c.getImagePath()),
                c.getCachedImagePath() != null, c.isActive());
    }

    public static LeagueDto toDto(League l) {
        return new LeagueDto(l.getId(), l.getName(), l.getGameId());
    }

    public static SeasonDto toDto(Season s) {
        return new SeasonDto(s.getId(), s.getName(), s.isCurrent(), s.getStartedAt(), s.getEndedAt());
    }

    public static MatchDto toDto(Match m) {
        return new MatchDto(m.getId(), m.getMatchNo(), m.getRole(), m.getPerson1Id(), m.getCharacter1Id(),
                m.getPerson2Id(), m.getCharacter2Id(), m.getWinnerId(), m.getScore1(), m.getScore2(), m.getExternalRef(),
                m.getSource(), m.getCreatedAt());
    }
}
