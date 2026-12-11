package com.abdaalrana.arena.matches;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.CharacterEntity;
import com.abdaalrana.arena.games.CharacterRepository;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueAccess;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.leagues.LeagueReadService;
import com.abdaalrana.arena.leagues.LeagueRole;
import com.abdaalrana.arena.leagues.LeagueRoleRepository;
import com.abdaalrana.arena.leagues.Match;
import com.abdaalrana.arena.leagues.MatchRepository;
import com.abdaalrana.arena.leagues.ReadDtos.MatchDto;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.matches.MatchDtos.CreateMatchRequest;
import com.abdaalrana.arena.matches.MatchDtos.MatchRemoved;
import com.abdaalrana.arena.matches.MatchDtos.UpdateMatchRequest;
import com.abdaalrana.arena.people.PersonRepository;

/** Saving, undoing, fixing and deleting matches (PLAN.md 3.5, 5.2, 5.3, 6.3). */
@Service
public class MatchWriteService {

    static final Duration UNDO_WINDOW = Duration.ofSeconds(10);

    private final LeagueAccess access;
    private final SeasonRepository seasons;
    private final MatchRepository matches;
    private final LeagueMemberRepository members;
    private final LeagueRoleRepository roles;
    private final CharacterRepository characters;
    private final PersonRepository people;
    private final GameRegistry games;
    private final EventLog events;
    private final Clock clock;

    public MatchWriteService(LeagueAccess access, SeasonRepository seasons, MatchRepository matches,
            LeagueMemberRepository members, LeagueRoleRepository roles, CharacterRepository characters,
            PersonRepository people, GameRegistry games, EventLog events, Clock clock) {
        this.access = access;
        this.seasons = seasons;
        this.matches = matches;
        this.members = members;
        this.roles = roles;
        this.characters = characters;
        this.people = people;
        this.games = games;
        this.events = events;
        this.clock = clock;
    }

    /** created = false when the idempotency key was already used (a retried save). */
    public record Saved(MatchDto match, boolean created) {
    }

    @Transactional
    public Saved create(Long leagueId, CreateMatchRequest req, UUID idempotencyKey, AuthUser user) {
        League league = access.requireWriter(leagueId, user);

        Match existing = matches.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing != null) return replay(existing, leagueId);

        Season season = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_CURRENT_SEASON", "This league has no current season."));
        // Re-check after waiting for the lock: a parallel retry may have saved it meanwhile.
        existing = matches.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing != null) return replay(existing, leagueId);

        if (req.person1Id().equals(req.person2Id())) {
            throw ApiException.badRequest("SAME_PLAYER", "A player can't play against themselves.");
        }
        requireActiveMember(leagueId, req.person1Id());
        requireActiveMember(leagueId, req.person2Id());
        requireWinner(req.winnerId(), req.person1Id(), req.person2Id());
        requireCharacter(league, req.character1Id());
        requireCharacter(league, req.character2Id());
        String role = requireRole(leagueId, req.role(), true);
        String ref = checkExternalRef(league, req.externalRef(), null);

        Match m = new Match();
        m.setLeagueId(leagueId);
        m.setSeasonId(season.getId());
        m.setMatchNo(matches.maxMatchNo(season.getId()) + 1);
        m.setRole(role);
        m.setPerson1Id(req.person1Id());
        m.setCharacter1Id(req.character1Id());
        m.setPerson2Id(req.person2Id());
        m.setCharacter2Id(req.character2Id());
        m.setWinnerId(req.winnerId());
        m.setScore1(req.score1());
        m.setScore2(req.score2());
        m.setExternalRef(ref);
        m.setSource("manual");
        m.setIdempotencyKey(idempotencyKey);
        m.setCreatedByUserId(user.id());
        m.setCreatedAt(clock.instant());
        matches.saveAndFlush(m);

        MatchDto dto = LeagueReadService.toDto(m);
        events.record(leagueId, user.id(), "match.created", dto);
        return new Saved(dto, true);
    }

    /** Looks up a save that already happened under this key (used after a unique-key race). */
    @Transactional(readOnly = true)
    public Saved findByKey(Long leagueId, UUID idempotencyKey) {
        return matches.findByIdempotencyKey(idempotencyKey).map(m -> replay(m, leagueId))
                .orElseThrow(() -> ApiException.conflict("SAVE_CONFLICT", "The match could not be saved. Try again."));
    }

    /**
     * The creator's 10-second undo: a hard delete, which frees the number. Only while it is still the
     * season's highest number, so numbers stay unique without renumbering (PLAN.md 5.2).
     */
    @Transactional
    public void undo(Long leagueId, Long matchId, AuthUser user) {
        access.requireLeague(leagueId);
        Season season = seasons.lockCurrent(leagueId).orElse(null);
        Match m = matches.findByIdAndLeagueIdAndDeletedAtIsNull(matchId, leagueId)
                .orElseThrow(() -> ApiException.notFound("Match"));
        if (!Objects.equals(m.getCreatedByUserId(), user.id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "Only the person who saved it can undo it.");
        }
        Instant now = clock.instant();
        boolean inWindow = !now.isAfter(m.getCreatedAt().plus(UNDO_WINDOW));
        boolean latest = season != null && season.getId().equals(m.getSeasonId())
                && matches.maxMatchNo(season.getId()) == m.getMatchNo();
        if (!inWindow || !latest) {
            throw ApiException.conflict("UNDO_TOO_LATE", "Too late to undo. Ask the admin to delete it from History.");
        }
        matches.delete(m);
        matches.flush();
        events.record(leagueId, user.id(), "match.undone", new MatchRemoved(m.getId(), m.getMatchNo(), m.getSeasonId()));
    }

    /** Admin fix from History. Inactive members stay valid here: old matches may involve them. */
    @Transactional
    public MatchDto update(Long leagueId, Long matchId, UpdateMatchRequest req, AuthUser user) {
        League league = access.requireLeague(leagueId);
        Match m = matches.findByIdAndLeagueIdAndDeletedAtIsNull(matchId, leagueId)
                .orElseThrow(() -> ApiException.notFound("Match"));
        if (req.role() != null) m.setRole(requireRole(leagueId, req.role(), false));
        if (req.person1Id() != null) m.setPerson1Id(requirePerson(req.person1Id()));
        if (req.person2Id() != null) m.setPerson2Id(requirePerson(req.person2Id()));
        if (req.character1Id() != null) m.setCharacter1Id(requireCharacter(league, req.character1Id()).getId());
        if (req.character2Id() != null) m.setCharacter2Id(requireCharacter(league, req.character2Id()).getId());
        if (req.winnerId() != null) m.setWinnerId(req.winnerId());
        if (req.score1() != null) m.setScore1(req.score1());
        if (req.score2() != null) m.setScore2(req.score2());
        if (req.externalRef() != null) m.setExternalRef(checkExternalRef(league, req.externalRef(), m.getId()));
        if (req.note() != null) m.setNote(req.note().isBlank() ? null : req.note().trim());
        if (m.getPerson1Id().equals(m.getPerson2Id())) {
            throw ApiException.badRequest("SAME_PLAYER", "A player can't play against themselves.");
        }
        requireWinner(m.getWinnerId(), m.getPerson1Id(), m.getPerson2Id());
        matches.saveAndFlush(m);
        MatchDto dto = LeagueReadService.toDto(m);
        events.record(leagueId, user.id(), "match.updated", dto);
        return dto;
    }

    /** Admin delete from History: soft, so the number stays taken (a visible gap) and the row is kept. */
    @Transactional
    public void delete(Long leagueId, Long matchId, AuthUser user) {
        access.requireLeague(leagueId);
        Match m = matches.findByIdAndLeagueIdAndDeletedAtIsNull(matchId, leagueId)
                .orElseThrow(() -> ApiException.notFound("Match"));
        m.setDeletedAt(clock.instant());
        events.record(leagueId, user.id(), "match.deleted", new MatchRemoved(m.getId(), m.getMatchNo(), m.getSeasonId()));
    }

    private Saved replay(Match existing, Long leagueId) {
        if (!existing.getLeagueId().equals(leagueId) || existing.getDeletedAt() != null) {
            throw ApiException.conflict("IDEMPOTENCY_KEY_REUSED", "That Idempotency-Key was already used.");
        }
        return new Saved(LeagueReadService.toDto(existing), false);
    }

    private void requireActiveMember(Long leagueId, Long personId) {
        if (!members.existsByLeagueIdAndPersonIdAndActiveTrue(leagueId, personId)) {
            throw ApiException.badRequest("NOT_A_LEAGUE_PLAYER", "Both players must be active in this league.");
        }
    }

    private Long requirePerson(Long personId) {
        if (!people.existsById(personId)) throw ApiException.badRequest("UNKNOWN_PLAYER", "Unknown player.");
        return personId;
    }

    private static void requireWinner(Long winnerId, Long p1, Long p2) {
        if (!winnerId.equals(p1) && !winnerId.equals(p2)) {
            throw ApiException.badRequest("BAD_WINNER", "The winner must be one of the two players.");
        }
    }

    private CharacterEntity requireCharacter(League league, Long characterId) {
        return characters.findById(characterId)
                .filter(c -> c.getGameId().equals(league.getGameId()) && c.isActive())
                .orElseThrow(() -> ApiException.badRequest("UNKNOWN_HERO", "Unknown hero."));
    }

    /** New matches need an active league role; admin edits may use any of the league's roles. */
    private String requireRole(Long leagueId, String name, boolean activeOnly) {
        String wanted = name.trim();
        return roles.findByLeagueIdOrderBySortOrderAsc(leagueId).stream()
                .filter(r -> r.getName().equals(wanted) && (!activeOnly || r.isActive()))
                .map(LeagueRole::getName)
                .findFirst()
                .orElseThrow(() -> ApiException.badRequest("UNKNOWN_ROLE", "That role isn't on this league's wheel."));
    }

    private String checkExternalRef(League league, String ref, Long ownMatchId) {
        if (ref == null || ref.isBlank()) return null;
        String value = ref.trim();
        GameDefinition game = games.find(league.getGameId()).orElseThrow();
        if (game.matchRef() == null || !Pattern.matches(game.matchRef().pattern(), value)) {
            String label = game.matchRef() == null ? "match reference" : game.matchRef().label();
            throw ApiException.badRequest("BAD_MATCH_REF", "That " + label + " doesn't look right.");
        }
        boolean taken = matches.existsByLeagueIdAndExternalRefAndDeletedAtIsNull(league.getId(), value);
        if (taken && (ownMatchId == null || !value.equals(matches.findById(ownMatchId).map(Match::getExternalRef).orElse(null)))) {
            throw ApiException.conflict("DUPLICATE_MATCH_REF", "That match is already recorded in this league.");
        }
        return value;
    }
}
