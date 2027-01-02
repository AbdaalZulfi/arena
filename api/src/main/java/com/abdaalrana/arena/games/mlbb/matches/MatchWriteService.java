package com.abdaalrana.arena.games.mlbb.matches;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.tournaments.TournamentPlay;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.LiveMatchDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.MatchDto;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.cards.MatchRule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRole;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRoleRepository;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueAccess;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.CreateMatchRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.KillRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.MatchRemoved;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.StartMatchRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.UpdateMatchRequest;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.WinnerRequest;
import com.abdaalrana.arena.users.UserRepository;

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
    private final UserRepository users;
    private final MlbbModule module;
    private final EventLog events;
    private final TournamentPlay play;
    private final TournamentHeroes tournamentHeroes;
    private final LiveMatches live;
    private final Clock clock;
    /** The cards that follow how a match's games end (Redo, Last Stand), in their order. */
    private final List<MatchRule> cardRules;

    public MatchWriteService(LeagueAccess access, SeasonRepository seasons, MatchRepository matches,
            LeagueMemberRepository members, LeagueRoleRepository roles, CharacterRepository characters,
            UserRepository users, MlbbModule module, EventLog events, TournamentPlay play, TournamentHeroes tournamentHeroes,
            LiveMatches live, Clock clock, List<MatchRule> cardRules) {
        this.cardRules = cardRules;
        this.access = access;
        this.seasons = seasons;
        this.matches = matches;
        this.members = members;
        this.roles = roles;
        this.characters = characters;
        this.users = users;
        this.module = module;
        this.events = events;
        this.play = play;
        this.tournamentHeroes = tournamentHeroes;
        this.live = live;
        this.clock = clock;
    }

    /** created = false when the idempotency key was already used (a retried save). */
    public record Saved(MatchDto match, boolean created) {
    }

    @Transactional
    public Saved create(Long leagueId, CreateMatchRequest req, UUID idempotencyKey, AuthUser user) {
        module.requireLeague(leagueId);
        League league = access.requireWriter(leagueId, user);

        Match existing = matches.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing != null) return replay(existing, leagueId);

        Season season = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_CURRENT_SEASON", "This league has no current season."));
        // Re-check after waiting for the lock: a parallel retry may have saved it meanwhile.
        existing = matches.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing != null) return replay(existing, leagueId);

        String role = requireFixture(league, new StartMatchRequest(req.role(), req.player1Id(), req.character1Id(),
                req.player2Id(), req.character2Id(), req.seriesId()));
        requireScorer(req.seriesId(), req.player1Id(), req.player2Id(), user);
        requireWinner(req.winnerId(), req.player1Id(), req.player2Id());
        String ref = checkExternalRef(league, req.externalRef(), null);

        Match m = new Match();
        m.setLeagueId(leagueId);
        m.setSeasonId(season.getId());
        m.setMatchNo(matches.maxMatchNo(season.getId()) + 1);
        m.setRole(role);
        m.setPlayer1Id(req.player1Id());
        m.setCharacter1Id(req.character1Id());
        m.setPlayer2Id(req.player2Id());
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
        // Saved: it isn't being played any more, on any screen that has it up.
        for (LiveMatchDto down : live.finished(leagueId, m.getPlayer1Id(), m.getPlayer2Id())) stopped(leagueId, user, down, true);

        MatchDto dto = MatchDto.of(m, play.tournamentOfSeries(req.seriesId()));
        events.record(leagueId, user.id(), "match.created", dto);
        if (req.seriesId() != null) {
            // A replay after a Redo: lost, and the wiped game counts again (before the bracket is brought up to date).
            settleCards(leagueId, req.seriesId(), m.getId(), user.id());
            play.link(req.seriesId(), m.getId(), user.id());
        }
        return new Saved(dto, true);
    }

    /**
     * Start on Face-off: the match is being played, for everyone to see. Same checks as saving it. A match
     * these two already have up is joined, not started again: its score stays. The season's lock makes two
     * phones starting at the same moment take turns, so they end up on one match. joined() tells the two
     * apart (the call answers 201 for a new match, 200 for one that was already up).
     */
    @Transactional
    public LiveMatches.Started start(Long leagueId, StartMatchRequest req, AuthUser user) {
        module.requireLeague(leagueId);
        League league = access.requireWriter(leagueId, user);
        seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_CURRENT_SEASON", "This league has no current season."));
        String role = requireFixture(league, req);
        requireScorer(req.seriesId(), req.player1Id(), req.player2Id(), user);
        if (req.winnerId() != null) requireWinner(req.winnerId(), req.player1Id(), req.player2Id());
        LiveMatches.Started started = live.start(leagueId, req, role, module.definition().score().max(), user.id());
        for (LiveMatchDto down : started.down()) stopped(leagueId, user, down, false);
        events.record(leagueId, user.id(), started.joined() ? "match.live" : "match.started", started.match());
        return started;
    }

    /** Someone who may score this match has it open: it stays up while they do. Changes nothing anyone sees. */
    @Transactional
    public LiveMatchDto here(Long leagueId, Long liveId, AuthUser user) {
        LiveMatchDto m = scoring(leagueId, liveId, user);
        return live.join(leagueId, m.id(), user.id()).orElseThrow(MatchWriteService::notLive);
    }

    /** One kill more or less in a match being played. Everyone on the match gets the new count. */
    @Transactional
    public LiveMatchDto kill(Long leagueId, Long liveId, KillRequest req, AuthUser user) {
        LiveMatchDto m = scoring(leagueId, liveId, user);
        if (req.delta() == 0) throw ApiException.badRequest("VALIDATION", "A kill is one more or one less.");
        LiveMatchDto now = live.kill(leagueId, m.id(), req.playerId(), req.delta(), module.definition().score().max(), user.id())
                .orElseThrow(() -> ApiException.badRequest("NOT_IN_MATCH", "That player isn't in this match."));
        events.record(leagueId, user.id(), "match.live", now);
        return now;
    }

    /** Marks the winner of a match being played, or takes the mark off. It's saved only by saving the match. */
    @Transactional
    public LiveMatchDto mark(Long leagueId, Long liveId, WinnerRequest req, AuthUser user) {
        LiveMatchDto m = scoring(leagueId, liveId, user);
        if (req.winnerId() != null) requireWinner(req.winnerId(), m.player1Id(), m.player2Id());
        LiveMatchDto now = live.mark(leagueId, m.id(), req.winnerId(), user.id()).orElseThrow(MatchWriteService::notLive);
        events.record(leagueId, user.id(), "match.live", now);
        return now;
    }

    /**
     * Left without saving. The match comes down once the last person scoring it has left; nothing up
     * (saved already, or someone else still has it open) is fine.
     */
    @Transactional
    public void stop(Long leagueId, AuthUser user) {
        module.requireLeague(leagueId);
        access.requireWriter(leagueId, user);
        for (LiveMatchDto down : live.leave(leagueId, user.id())) stopped(leagueId, user, down, false);
    }

    /** A match that was up is over, for every screen that has it: saved, left by everyone, or replaced. */
    private void stopped(Long leagueId, AuthUser user, LiveMatchDto down, boolean saved) {
        events.record(leagueId, user.id(), "match.stopped", Map.of("id", down.id(), "startedById", down.startedById(), "saved", saved));
    }

    /** The match being played that this person is about to change, if they may. */
    private LiveMatchDto scoring(Long leagueId, Long liveId, AuthUser user) {
        module.requireLeague(leagueId);
        access.requireWriter(leagueId, user);
        LiveMatchDto m = live.find(leagueId, liveId).orElseThrow(MatchWriteService::notLive);
        requireScorer(m.seriesId(), m.player1Id(), m.player2Id(), user);
        return m;
    }

    private static ApiException notLive() {
        return ApiException.conflict("MATCH_NOT_LIVE", "This match isn't being played any more.");
    }

    /**
     * Who starts, counts and saves a match (owner 2026-12-19): a tournament match, its two players and the
     * admin; any other match, anyone who plays in the league (one phone keeps score for two friends).
     */
    private static void requireScorer(Long seriesId, Long player1Id, Long player2Id, AuthUser user) {
        if (seriesId == null || user.isAdmin() || user.id().equals(player1Id) || user.id().equals(player2Id)) return;
        throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "A tournament match is scored by its two players or the admin.");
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
        module.requireLeague(leagueId);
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
        Long tournamentId = play.tournamentOfMatch(m.getId());
        Long seriesId = play.seriesOfMatch(m.getId());
        play.requireChangeAllowed(m.getId(), true, false);
        matches.delete(m);
        matches.flush();
        events.record(leagueId, user.id(), "match.undone", new MatchRemoved(m.getId(), m.getMatchNo(), m.getSeasonId()));
        if (seriesId != null) settleCards(leagueId, seriesId, null, user.id());
        if (tournamentId != null) play.refresh(tournamentId, user.id());
    }

    /** Admin fix from History. Inactive members stay valid here: old matches may involve them. */
    @Transactional
    public MatchDto update(Long leagueId, Long matchId, UpdateMatchRequest req, AuthUser user) {
        League league = module.requireLeague(leagueId);
        Match m = matches.findByIdAndLeagueIdAndDeletedAtIsNull(matchId, leagueId)
                .orElseThrow(() -> ApiException.notFound("Match"));
        boolean resultChanges = req.winnerId() != null && !req.winnerId().equals(m.getWinnerId());
        boolean playersOrRole = (req.player1Id() != null && !req.player1Id().equals(m.getPlayer1Id()))
                || (req.player2Id() != null && !req.player2Id().equals(m.getPlayer2Id()))
                || (req.role() != null && !req.role().equalsIgnoreCase(m.getRole() == null ? "" : m.getRole()));
        // Kills break ties in a tournament's table, so a fixed count can move the seeds.
        boolean killsChange = (req.score1() != null && req.score1() != m.getScore1())
                || (req.score2() != null && req.score2() != m.getScore2());
        play.requireChangeAllowed(m.getId(), resultChanges, playersOrRole);
        Long seriesId = play.seriesOfMatch(m.getId());
        if (seriesId != null && (req.character1Id() != null || req.character2Id() != null)) {
            tournamentHeroes.requireHeroes(seriesId, m.getPlayer1Id(),
                    req.character1Id() != null ? req.character1Id() : m.getCharacter1Id(), m.getPlayer2Id(),
                    req.character2Id() != null ? req.character2Id() : m.getCharacter2Id());
        }
        if (req.role() != null) m.setRole(requireRole(leagueId, req.role(), false));
        if (req.player1Id() != null) m.setPlayer1Id(requirePlayer(req.player1Id()));
        if (req.player2Id() != null) m.setPlayer2Id(requirePlayer(req.player2Id()));
        if (req.character1Id() != null) m.setCharacter1Id(requireCharacter(league, req.character1Id()).getId());
        if (req.character2Id() != null) m.setCharacter2Id(requireCharacter(league, req.character2Id()).getId());
        if (req.winnerId() != null) m.setWinnerId(req.winnerId());
        if (req.score1() != null) m.setScore1(req.score1());
        if (req.score2() != null) m.setScore2(req.score2());
        if (req.externalRef() != null) m.setExternalRef(checkExternalRef(league, req.externalRef(), m.getId()));
        if (req.note() != null) m.setNote(req.note().isBlank() ? null : req.note().trim());
        if (m.getPlayer1Id().equals(m.getPlayer2Id())) {
            throw ApiException.badRequest("SAME_PLAYER", "A player can't play against themselves.");
        }
        requireWinner(m.getWinnerId(), m.getPlayer1Id(), m.getPlayer2Id());
        matches.saveAndFlush(m);
        MatchDto dto = MatchDto.of(m, play.tournamentOfMatch(m.getId()));
        events.record(leagueId, user.id(), "match.updated", dto);
        if (resultChanges || killsChange) {
            if (seriesId != null && resultChanges) settleCards(leagueId, seriesId, null, user.id());
            Long tournamentId = play.tournamentOfMatch(m.getId());
            if (tournamentId != null) play.refresh(tournamentId, user.id());
        }
        return dto;
    }

    /** Admin delete from History: soft, so the number stays taken (a visible gap) and the row is kept. */
    @Transactional
    public void delete(Long leagueId, Long matchId, AuthUser user) {
        module.requireLeague(leagueId);
        Match m = matches.findByIdAndLeagueIdAndDeletedAtIsNull(matchId, leagueId)
                .orElseThrow(() -> ApiException.notFound("Match"));
        play.requireChangeAllowed(m.getId(), true, false);
        m.setDeletedAt(clock.instant());
        matches.flush();
        events.record(leagueId, user.id(), "match.deleted", new MatchRemoved(m.getId(), m.getMatchNo(), m.getSeasonId()));
        Long seriesId = play.seriesOfMatch(m.getId());
        if (seriesId != null) settleCards(leagueId, seriesId, null, user.id());
        Long tournamentId = play.tournamentOfMatch(m.getId());
        if (tournamentId != null) play.refresh(tournamentId, user.id());
    }

    private Saved replay(Match existing, Long leagueId) {
        if (!existing.getLeagueId().equals(leagueId) || existing.getDeletedAt() != null) {
            throw ApiException.conflict("IDEMPOTENCY_KEY_REUSED", "That Idempotency-Key was already used.");
        }
        return new Saved(MatchDto.of(existing, play.tournamentOfMatch(existing.getId())), false);
    }

    /** Two active players, real heroes, a role on the wheel and, in a tournament, the series as drawn. The role. */
    private String requireFixture(League league, StartMatchRequest req) {
        if (req.player1Id().equals(req.player2Id())) {
            throw ApiException.badRequest("SAME_PLAYER", "A player can't play against themselves.");
        }
        requireActiveMember(league.getId(), req.player1Id());
        requireActiveMember(league.getId(), req.player2Id());
        requireCharacter(league, req.character1Id());
        requireCharacter(league, req.character2Id());
        String role = requireRole(league.getId(), req.role(), true);
        if (req.seriesId() != null) {
            play.requirePlayable(league.getId(), req.seriesId(), req.player1Id(), req.player2Id(), role);
            tournamentHeroes.requireHeroes(req.seriesId(), req.player1Id(), req.character1Id(), req.player2Id(), req.character2Id());
        }
        return role;
    }

    private void requireActiveMember(Long leagueId, Long userId) {
        if (!members.existsByLeagueIdAndUserIdAndActiveTrue(leagueId, userId)) {
            throw ApiException.badRequest("NOT_A_LEAGUE_PLAYER", "Both players must be active in this league.");
        }
    }

    private Long requirePlayer(Long userId) {
        if (!users.existsById(userId)) throw ApiException.badRequest("UNKNOWN_PLAYER", "Unknown player.");
        return userId;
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
        GameDefinition game = module.definition();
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

    private void settleCards(Long leagueId, Long seriesId, Long saving, Long actorId) {
        for (MatchRule rule : cardRules) rule.settle(leagueId, seriesId, saving, actorId);
    }
}
