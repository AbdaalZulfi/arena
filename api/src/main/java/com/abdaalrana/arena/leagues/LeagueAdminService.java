package com.abdaalrana.arena.leagues;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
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
import com.abdaalrana.arena.common.MediaUrls;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CloseSeasonRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CreateLeagueRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.MemberInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.RoleInput;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.SeasonClosed;
import com.abdaalrana.arena.leagues.ReadDtos.LeagueDto;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.leagues.ReadDtos.RoleDto;
import com.abdaalrana.arena.leagues.ReadDtos.SeasonDto;
import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;

/** Admin-only league management: players, roles, new leagues, closing a season. */
@Service
public class LeagueAdminService {

    private static final java.util.regex.Pattern SEASON_NAME = java.util.regex.Pattern.compile("[A-Za-z0-9 .'&-]{1,40}");

    private final LeagueAccess access;
    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;
    private final LeagueRoleRepository roles;
    private final SeasonRepository seasons;
    private final MatchRepository matches;
    private final PersonRepository people;
    private final GameRegistry games;
    private final EventLog events;
    private final MediaUrls media;
    private final Clock clock;

    public LeagueAdminService(LeagueAccess access, LeagueRepository leagues, LeagueMemberRepository members,
            LeagueRoleRepository roles, SeasonRepository seasons, MatchRepository matches, PersonRepository people,
            GameRegistry games, EventLog events, MediaUrls media, Clock clock) {
        this.access = access;
        this.leagues = leagues;
        this.members = members;
        this.roles = roles;
        this.seasons = seasons;
        this.matches = matches;
        this.people = people;
        this.games = games;
        this.events = events;
        this.media = media;
        this.clock = clock;
    }

    /**
     * Replaces the league's player list (PLAN.md 6.3). New names create people (or reuse a person
     * with that name from another league); anyone missing becomes inactive, never deleted, so their
     * old matches still count.
     */
    @Transactional
    public List<MemberDto> replaceMembers(Long leagueId, List<MemberInput> input, AuthUser user) {
        access.requireLeague(leagueId);
        requireUniqueNames(input.stream().map(MemberInput::name).toList(), "DUPLICATE_PLAYER", "player");
        Map<Long, LeagueMember> existing = members.findByLeagueIdOrderByActiveDescSortOrderAsc(leagueId).stream()
                .collect(Collectors.toMap(LeagueMember::getPersonId, Function.identity()));
        Set<Long> seen = new HashSet<>();
        for (MemberInput row : input) {
            String name = row.name().trim();
            Person person;
            if (row.personId() != null) {
                person = people.findById(row.personId())
                        .orElseThrow(() -> ApiException.badRequest("UNKNOWN_PLAYER", "Unknown player."));
                if (!person.getName().equals(name)) {
                    people.findByName(name).filter(other -> !other.getId().equals(person.getId())).ifPresent(other -> {
                        throw ApiException.conflict("PERSON_EXISTS", "Another player is already called " + name + ".");
                    });
                    person.setName(name);
                }
            } else {
                person = people.findByName(name).orElseGet(() -> people.save(new Person(name)));
            }
            if (!seen.add(person.getId())) {
                throw ApiException.badRequest("DUPLICATE_PLAYER", person.getName() + " is in the list twice.");
            }
            LeagueMember member = existing.get(person.getId());
            if (member == null) member = new LeagueMember(leagueId, person.getId(), row.sortOrder());
            member.setSortOrder(row.sortOrder());
            member.setActive(row.active());
            members.save(member);
        }
        existing.values().stream().filter(m -> !seen.contains(m.getPersonId())).forEach(m -> m.setActive(false));
        events.record(leagueId, user.id(), "lists.updated", new ListsUpdated("members"));
        return memberDtos(leagueId);
    }

    /**
     * Replaces the league's wheel roles. Missing roles become inactive. Renaming a role also renames
     * it on past matches, so per-role stats keep adding up.
     */
    @Transactional
    public List<RoleDto> replaceRoles(Long leagueId, List<RoleInput> input, AuthUser user) {
        access.requireLeague(leagueId);
        requireUniqueNames(input.stream().map(RoleInput::name).toList(), "DUPLICATE_ROLE", "role");
        List<LeagueRole> current = roles.findByLeagueIdOrderBySortOrderAsc(leagueId);
        Map<Long, LeagueRole> byId = current.stream().collect(Collectors.toMap(LeagueRole::getId, Function.identity()));
        Map<String, LeagueRole> byName = current.stream().collect(Collectors.toMap(LeagueRole::getName, Function.identity()));
        Set<Long> seen = new HashSet<>();
        for (RoleInput row : input) {
            String name = row.name().trim();
            LeagueRole role;
            if (row.id() != null) {
                role = byId.get(row.id());
                if (role == null) throw ApiException.badRequest("UNKNOWN_ROLE", "That role isn't in this league.");
                if (!role.getName().equals(name)) {
                    LeagueRole clash = byName.get(name);
                    if (clash != null && !clash.getId().equals(role.getId())) {
                        throw ApiException.conflict("DUPLICATE_ROLE", "There is already a role called " + name + ".");
                    }
                    matches.renameRole(leagueId, role.getName(), name);
                    byName.remove(role.getName());
                    role.setName(name);
                    byName.put(name, role);
                }
            } else {
                role = byName.get(name);
                if (role == null) {
                    role = roles.save(new LeagueRole(leagueId, name, row.sortOrder(), null, null));
                    byName.put(name, role);
                }
            }
            if (!seen.add(role.getId())) throw ApiException.badRequest("DUPLICATE_ROLE", name + " is in the list twice.");
            role.setSortOrder(row.sortOrder());
            role.setActive(row.active());
            role.setColor(row.color());
            role.setIcon(row.icon());
        }
        current.stream().filter(r -> !seen.contains(r.getId())).forEach(r -> r.setActive(false));
        roles.flush();
        events.record(leagueId, user.id(), "lists.updated", new ListsUpdated("roles"));
        return roles.findByLeagueIdOrderBySortOrderAsc(leagueId).stream()
                .map(r -> new RoleDto(r.getId(), r.getName(), r.getSortOrder(), r.isActive(), r.getColor(), r.getIcon()))
                .toList();
    }

    /** A new league with the game's default roles and "Season 1". Players are added with PUT members. */
    @Transactional
    public LeagueDto createLeague(CreateLeagueRequest req, AuthUser user) {
        GameDefinition game = games.find(req.gameId())
                .orElseThrow(() -> ApiException.badRequest("UNKNOWN_GAME", "Unknown game."));
        String name = req.name().trim();
        if (leagues.findByGameIdAndName(game.id(), name).isPresent()) {
            throw ApiException.conflict("LEAGUE_EXISTS", "There is already a " + game.shortName() + " league called " + name + ".");
        }
        League league = leagues.save(new League(game.id(), name));
        for (int i = 0; i < game.defaultRoles().size(); i++) {
            GameDefinition.RoleDefault r = game.defaultRoles().get(i);
            roles.save(new LeagueRole(league.getId(), r.name(), i, r.color(), r.icon()));
        }
        Season first = new Season(league.getId(), "Season 1", true);
        first.setStartedAt(clock.instant());
        seasons.save(first);
        LeagueDto dto = LeagueReadService.toDto(league);
        events.record(null, user.id(), "league.created", dto);
        return dto;
    }

    /**
     * Ends the current season and starts a new one in one transaction (PLAN.md 3.6). Players, roles,
     * heroes and pictures carry over; nothing is deleted.
     */
    @Transactional
    public SeasonClosed closeSeason(Long leagueId, CloseSeasonRequest req, AuthUser user) {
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
        events.record(leagueId, user.id(), "season.closed", result);
        return result;
    }

    private List<MemberDto> memberDtos(Long leagueId) {
        members.flush();
        Map<Long, Person> byId = new HashMap<>();
        people.findAll().forEach(p -> byId.put(p.getId(), p));
        return members.findByLeagueIdOrderByActiveDescSortOrderAsc(leagueId).stream()
                .map(m -> {
                    Person p = byId.get(m.getPersonId());
                    return new MemberDto(m.getPersonId(), p.getName(), media.upload(p.getPhotoPath()), m.getSortOrder(),
                            m.isActive());
                })
                .toList();
    }

    private static void requireUniqueNames(List<String> names, String code, String noun) {
        if (names.isEmpty()) throw ApiException.badRequest("EMPTY_LIST", "The " + noun + " list can't be empty.");
        Set<String> seen = new HashSet<>();
        for (String n : names) {
            if (!seen.add(n.trim().toLowerCase(Locale.ROOT))) {
                throw ApiException.badRequest(code, n.trim() + " is in the list twice.");
            }
        }
    }
}
