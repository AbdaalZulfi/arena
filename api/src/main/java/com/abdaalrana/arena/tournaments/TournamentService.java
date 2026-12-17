package com.abdaalrana.arena.tournaments;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueAccess;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.tournaments.TournamentDtos.AnnounceRequest;
import com.abdaalrana.arena.tournaments.TournamentDtos.EntryDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.SeriesDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TitleHoldDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentDto;

/** Tournaments and the titles they're played for (PLAN.md 3.9). */
@Service
public class TournamentService {

    /** How far ahead the join-by time may be. */
    static final Duration MAX_LEAD = Duration.ofDays(30);

    private final TournamentRepository tournaments;
    private final TitleRepository titles;
    private final SeasonRepository seasons;
    private final LeagueMemberRepository members;
    private final LeagueAccess access;
    private final TitleDraw draw;
    private final TournamentEngine engine;
    private final RandomGenerator random;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final TournamentPushes pushes;

    public TournamentService(TournamentRepository tournaments, TitleRepository titles, SeasonRepository seasons,
            LeagueMemberRepository members, LeagueAccess access, TitleDraw draw, TournamentEngine engine,
            RandomGenerator random, EventLog events, JdbcClient jdbc, Clock clock, TournamentPushes pushes) {
        this.pushes = pushes;
        this.tournaments = tournaments;
        this.titles = titles;
        this.seasons = seasons;
        this.members = members;
        this.access = access;
        this.draw = draw;
        this.engine = engine;
        this.random = random;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ reads

    @Transactional(readOnly = true)
    public List<TournamentDto> list(Long leagueId) {
        access.requireLeague(leagueId);
        return dtos(tournaments.findTop50ByLeagueIdOrderByIdDesc(leagueId));
    }

    @Transactional(readOnly = true)
    public TournamentDto get(Long leagueId, Long id) {
        return dto(tournaments.findByIdAndLeagueId(id, leagueId).orElseThrow(() -> ApiException.notFound("Tournament")));
    }

    /** Every hold of every title in the league, current ones first, newest first. */
    @Transactional(readOnly = true)
    public List<TitleHoldDto> holds(Long leagueId) {
        access.requireLeague(leagueId);
        return jdbc.sql("""
                select h.title_id, t.name, h.user_id, h.tournament_id, h.since, h.until, h.defences
                from title_holds h join titles t on t.id = h.title_id
                where h.league_id = :league
                order by (h.until is null) desc, h.since desc, h.id desc""")
                .param("league", leagueId)
                .query((rs, n) -> new TitleHoldDto(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getLong(4),
                        rs.getTimestamp(5).toInstant(),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(), rs.getInt(7)))
                .list();
    }

    // ------------------------------------------------------------------ admin writes

    @Transactional
    public TournamentDto announce(Long leagueId, AnnounceRequest body, AuthUser admin) {
        League league = access.requireLeague(leagueId);
        Season season = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_SEASON", "This league has no current season."));
        if (tournaments.hasOpen(leagueId)) {
            throw ApiException.conflict("TOURNAMENT_OPEN", "Finish or cancel the current tournament first.");
        }
        Instant now = clock.instant();
        if (!body.joinBy().isAfter(now)) throw ApiException.badRequest("BAD_JOIN_BY", "Join by must be in the future.");
        if (body.joinBy().isAfter(now.plus(MAX_LEAD))) {
            throw ApiException.badRequest("BAD_JOIN_BY", "Join by can be at most 30 days ahead.");
        }
        if (body.startsAt() != null && body.startsAt().isBefore(body.joinBy())) {
            throw ApiException.badRequest("BAD_STARTS_AT", "The start can't be before entries close.");
        }
        if (body.format() != null && !Bracket.FORMATS.contains(body.format())) {
            throw ApiException.badRequest("BAD_FORMAT", "Unknown format.");
        }

        List<Long> pool = titles.findByGameIdOrderByIdAsc(league.getGameId()).stream().map(Title::getId).toList();
        Map<Long, Long> holders = currentHolders(leagueId, true);
        List<Long> held = holders.keySet().stream().sorted().toList();
        Set<Long> playedFor = new HashSet<>(jdbc.sql("""
                select distinct title_id from tournaments where league_id = :league and status <> 'cancelled'""")
                .param("league", leagueId).query(Long.class).list());
        Long titleId = draw.draw(pool, held, playedFor);
        if (titleId == null) throw ApiException.conflict("NO_TITLES", "This game has no titles to play for.");
        String format = body.format() != null ? body.format() : Bracket.FORMATS.get(random.nextInt(Bracket.FORMATS.size()));

        Tournament t = new Tournament();
        t.setLeagueId(leagueId);
        t.setSeasonId(season.getId());
        t.setTitleId(titleId);
        t.setDefenderUserId(holders.get(titleId));
        t.setFormat(format);
        t.setJoinBy(body.joinBy());
        t.setStartsAt(body.startsAt());
        t.setCreatedBy(admin.id());
        t.setCreatedAt(now);
        tournaments.save(t);
        // The holder defends: they're in without asking.
        if (t.getDefenderUserId() != null) addEntry(t.getId(), t.getDefenderUserId(), now);
        record(t, admin, "tournament.announced");
        pushes.announced(t, admin.id());
        return dto(t);
    }

    @Transactional
    public TournamentDto start(Long leagueId, Long id, AuthUser admin) {
        Tournament t = lock(leagueId, id);
        requireStatus(t, Tournament.ANNOUNCED, "Only an announced tournament can start.");
        List<Long> players = entrants(t.getId());
        if (players.size() < 2) {
            throw ApiException.conflict("TOO_FEW_PLAYERS", "At least two players must join first.");
        }
        t.setStatus(Tournament.LIVE);
        t.setStartedAt(clock.instant());
        playInCurrentSeason(t);
        engine.generate(t, players);
        record(t, admin, "tournament.started");
        pushes.started(t, players, admin.id());
        return dto(t);
    }

    /**
     * Tournaments whose join-by time has passed (user decision 2026-12-14: they start by themselves):
     * with two or more players they go live, otherwise they're cancelled. Returns how many changed.
     */
    @Transactional
    public int autoStartDue() {
        Instant now = clock.instant();
        List<long[]> due = jdbc.sql("select id, league_id from tournaments where status = 'announced' and join_by <= :now order by id")
                .param("now", java.sql.Timestamp.from(now))
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)})
                .list();
        int changed = 0;
        for (long[] row : due) {
            Tournament t = lock(row[1], row[0]);
            if (!Tournament.ANNOUNCED.equals(t.getStatus()) || t.getJoinBy().isAfter(now)) continue;
            List<Long> players = entrants(t.getId());
            if (players.size() >= 2) {
                t.setStatus(Tournament.LIVE);
                t.setStartedAt(now);
                playInCurrentSeason(t);
                engine.generate(t, players);
                record(t, (Long) null, "tournament.started");
                pushes.started(t, players, null);
            } else {
                t.setStatus(Tournament.CANCELLED);
                t.setEndedAt(now);
                record(t, (Long) null, "tournament.cancelled");
                pushes.cancelled(t, players, null, true);
            }
            changed++;
        }
        return changed;
    }

    /** A season may have ended since it was announced; its matches count for the one it's played in. */
    private void playInCurrentSeason(Tournament t) {
        seasons.findByLeagueIdAndCurrentTrue(t.getLeagueId()).ifPresent(s -> t.setSeasonId(s.getId()));
    }

    /** How long before entries close the last call goes out. */
    static final Duration LAST_CALL = Duration.ofHours(1);

    /**
     * The last call (PLAN.md 3.10): within an hour of entries closing, everyone who hasn't joined gets
     * one push, once per tournament. Returns how many tournaments it went out for.
     */
    @Transactional
    public int remindClosing() {
        Instant now = clock.instant();
        List<long[]> due = jdbc.sql("""
                select id, league_id from tournaments
                where status = 'announced' and reminder_sent_at is null and join_by > :now and join_by <= :soon order by id""")
                .param("now", java.sql.Timestamp.from(now)).param("soon", java.sql.Timestamp.from(now.plus(LAST_CALL)))
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)})
                .list();
        int sent = 0;
        for (long[] row : due) {
            Tournament t = lock(row[1], row[0]);
            if (t.getReminderSentAt() != null || !Tournament.ANNOUNCED.equals(t.getStatus())) continue;
            t.setReminderSentAt(now);
            record(t, (Long) null, "tournament.reminded");
            pushes.closingSoon(t, entrants(t.getId()));
            sent++;
        }
        return sent;
    }

    /** The champion takes the title: from its holder if someone else had it, or as a defence. */
    @Transactional
    public TournamentDto crown(Long leagueId, Long id, Long championId, AuthUser admin) {
        Tournament t = lock(leagueId, id);
        requireStatus(t, Tournament.LIVE, "Start the tournament before crowning a champion.");
        if (!entrants(t.getId()).contains(championId)) {
            throw ApiException.badRequest("NOT_AN_ENTRANT", "The champion must be one of the players in it.");
        }
        engine.award(t, championId, admin.id());
        return dto(t);
    }

    @Transactional
    public TournamentDto cancel(Long leagueId, Long id, AuthUser admin) {
        Tournament t = lock(leagueId, id);
        if (!t.isOpen()) throw ApiException.conflict("TOURNAMENT_CLOSED", "This tournament is already over.");
        t.setStatus(Tournament.CANCELLED);
        t.setEndedAt(clock.instant());
        record(t, admin, "tournament.cancelled");
        pushes.cancelled(t, entrants(t.getId()), admin.id(), false);
        return dto(t);
    }

    // ------------------------------------------------------------------ player writes

    @Transactional
    public TournamentDto join(Long leagueId, Long id, AuthUser user) {
        Tournament t = lock(leagueId, id);
        requireEntriesOpen(t);
        if (!members.existsByLeagueIdAndUserIdAndActiveTrue(leagueId, user.id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_A_MEMBER", "You're not a player in this league.");
        }
        if (!entrants(t.getId()).contains(user.id())) {
            addEntry(t.getId(), user.id(), clock.instant());
            record(t, user, "tournament.joined");
        }
        return dto(t);
    }

    @Transactional
    public TournamentDto leave(Long leagueId, Long id, AuthUser user) {
        Tournament t = lock(leagueId, id);
        requireEntriesOpen(t);
        // A title that comes back drags its holder in (user decision 2026-12-14): no backing out.
        if (user.id().equals(t.getDefenderUserId())) {
            throw ApiException.conflict("DEFENDER_CANT_LEAVE", "You hold this title, so you have to defend it.");
        }
        int removed = jdbc.sql("delete from tournament_entries where tournament_id = :t and user_id = :u")
                .param("t", t.getId()).param("u", user.id()).update();
        if (removed > 0) record(t, user, "tournament.left");
        return dto(t);
    }

    // ------------------------------------------------------------------ helpers

    private Tournament lock(Long leagueId, Long id) {
        return tournaments.lock(id, leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
    }

    private static void requireStatus(Tournament t, String status, String message) {
        if (!status.equals(t.getStatus())) throw ApiException.conflict("WRONG_STATUS", message);
    }

    private void requireEntriesOpen(Tournament t) {
        requireStatus(t, Tournament.ANNOUNCED, "Entries are closed: the tournament has started or ended.");
        if (clock.instant().isAfter(t.getJoinBy())) {
            throw ApiException.conflict("ENTRIES_CLOSED", "The join-by time has passed.");
        }
    }

    /** The players in the order they joined (the engine's entry order). */
    List<Long> entrantsOf(Long tournamentId) {
        return entrants(tournamentId);
    }

    /** Title id -> current holder in the league; activeOnly keeps holders who are still active members. */
    private Map<Long, Long> currentHolders(Long leagueId, boolean activeOnly) {
        Map<Long, Long> out = new HashMap<>();
        jdbc.sql("""
                select h.title_id, h.user_id from title_holds h
                where h.league_id = :league and h.until is null
                  and (not :activeOnly or exists (select 1 from league_members m
                       where m.league_id = h.league_id and m.user_id = h.user_id and m.active))""")
                .param("league", leagueId).param("activeOnly", activeOnly)
                .query(rs -> {
                    out.put(rs.getLong(1), rs.getLong(2));
                });
        return out;
    }

    private void addEntry(Long tournamentId, Long userId, Instant at) {
        jdbc.sql("insert into tournament_entries (tournament_id, user_id, joined_at) values (:t, :u, :at)")
                .param("t", tournamentId).param("u", userId).param("at", java.sql.Timestamp.from(at)).update();
    }

    private List<Long> entrants(Long tournamentId) {
        return entries(tournamentId).stream().map(EntryDto::userId).toList();
    }

    private List<EntryDto> entries(Long tournamentId) {
        return entries(List.of(tournamentId)).getOrDefault(tournamentId, List.of());
    }

    /** Tournament id -> its entries in the order they joined (absent if none). */
    private Map<Long, List<EntryDto>> entries(Collection<Long> tournamentIds) {
        Map<Long, List<EntryDto>> out = new HashMap<>();
        if (tournamentIds.isEmpty()) return out;
        jdbc.sql("""
                select tournament_id, user_id, joined_at from tournament_entries
                where tournament_id in (:t) order by joined_at, user_id""")
                .param("t", tournamentIds)
                .query(rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new EntryDto(rs.getLong(2), rs.getTimestamp(3).toInstant()));
                });
        return out;
    }

    private void record(Tournament t, AuthUser actor, String kind) {
        record(t, actor == null ? null : actor.id(), kind);
    }

    private void record(Tournament t, Long actorId, String kind) {
        events.record(t.getLeagueId(), actorId, kind, new TournamentChanged(t.getId(), t.getStatus()));
    }

    private TournamentDto dto(Tournament t) {
        return dtos(List.of(t)).get(0);
    }

    /**
     * The DTOs for many tournaments in four queries whatever their number (titles, series, played
     * matches, entries), in the given order.
     */
    private List<TournamentDto> dtos(List<Tournament> list) {
        if (list.isEmpty()) return List.of();
        List<Long> ids = list.stream().map(Tournament::getId).toList();
        Map<Long, String> titleNames = new HashMap<>();
        titles.findAllById(list.stream().map(Tournament::getTitleId).distinct().toList())
                .forEach(title -> titleNames.put(title.getId(), title.getName()));
        Map<Long, List<SeriesView>> views = engine.viewAll(ids);
        Map<Long, List<EntryDto>> entries = entries(ids);
        return list.stream().map(t -> {
            List<SeriesDto> series = views.getOrDefault(t.getId(), List.of()).stream().map(v -> {
                TournamentSeries s = v.series();
                return new SeriesDto(s.getId(), s.getStage(), s.getRound(), s.getSlot(), s.getRole(), s.getPlayer1Id(),
                        s.getPlayer2Id(), s.getWinsNeeded(), s.getHeadStart1(), s.getHeadStart2(), v.wins1(), v.wins2(),
                        v.score1(), v.score2(), v.winnerId(), v.matchIds());
            }).toList();
            return new TournamentDto(t.getId(), t.getLeagueId(), t.getSeasonId(), t.getTitleId(),
                    titleNames.getOrDefault(t.getTitleId(), ""), t.getDefenderUserId(), t.getFormat(), t.getStatus(),
                    t.getJoinBy(), t.getStartsAt(), t.getChampionUserId(), entries.getOrDefault(t.getId(), List.of()),
                    t.getCreatedAt(), t.getStartedAt(), t.getEndedAt(), series);
        }).toList();
    }
}
