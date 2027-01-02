package com.abdaalrana.arena.tournaments;

import com.abdaalrana.arena.cards.CardDtos.CardRefDto;
import com.abdaalrana.arena.cards.CardService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.jobrunr.jobs.annotations.Job;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueAccess;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.leagues.ReadDtos.FrameDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.EntryDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.NextTournamentDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.PastTournamentsDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.SeriesGameDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.SeriesDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TitleHoldDto;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentDto;

/** Tournaments and the titles they're played for (PLAN.md 3.9). */
@Service
public class TournamentService {

    /** How far ahead the join-by time may be. */
    /** Past tournaments a page brings unless told otherwise, and at most. */
    private static final int PAST_PAGE = 20;
    private static final int PAST_MOST = 50;

    private final TournamentRepository tournaments;
    private final TitleRepository titles;
    private final SeasonRepository seasons;
    private final LeagueMemberRepository members;
    private final LeagueAccess access;
    private final TitleDraw draw;
    private final CardService cards;
    private final TournamentEngine engine;
    private final RandomGenerator random;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final TournamentPushes pushes;
    private final GameModules modules;

    public TournamentService(TournamentRepository tournaments, TitleRepository titles, SeasonRepository seasons,
            LeagueMemberRepository members, LeagueAccess access, TitleDraw draw, TournamentEngine engine,
            RandomGenerator random, EventLog events, JdbcClient jdbc, Clock clock, TournamentPushes pushes, CardService cards,
            GameModules modules) {
        this.modules = modules;
        this.pushes = pushes;
        this.cards = cards;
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

    /** Every finished tournament the user played, newest first (the Recaps page: the list has only the latest 50). */
    @Transactional(readOnly = true)
    public List<TournamentDto> played(Long leagueId, Long userId) {
        access.requireLeague(leagueId);
        List<Long> ids = jdbc.sql("""
                select t.id from tournaments t join tournament_entries e on e.tournament_id = t.id and e.user_id = :u
                where t.league_id = :l and t.status = 'finished' order by t.ended_at desc, t.id desc""")
                .param("l", leagueId).param("u", userId).query(Long.class).list();
        return dtos(inOrder(ids));
    }

    /**
     * Finished and cancelled tournaments, a page at a time, the latest to end first (owner 2027-01-02). before: the
     * last tournament of the page before this one; null for the first page.
     */
    @Transactional(readOnly = true)
    public PastTournamentsDto past(Long leagueId, Long before, Integer limit) {
        access.requireLeague(leagueId);
        int size = limit == null ? PAST_PAGE : Math.clamp(limit, 1, PAST_MOST);
        // One more than asked for says whether there is another page.
        List<Long> ids = jdbc.sql("""
                select t.id from tournaments t
                where t.league_id = :l and t.status in ('finished', 'cancelled')
                and (cast(:before as bigint) is null or (coalesce(t.ended_at, t.created_at), t.id) <
                    (select coalesce(b.ended_at, b.created_at), b.id from tournaments b where b.id = cast(:before as bigint) and b.league_id = :l))
                order by coalesce(t.ended_at, t.created_at) desc, t.id desc limit :n""")
                .param("l", leagueId).param("before", before, java.sql.Types.BIGINT).param("n", size + 1).query(Long.class).list();
        List<Long> page = ids.subList(0, Math.min(size, ids.size()));
        return new PastTournamentsDto(dtos(inOrder(page)), ids.size() > size ? page.getLast() : null);
    }

    private List<Tournament> inOrder(List<Long> ids) {
        Map<Long, Tournament> byId = new HashMap<>();
        tournaments.findAllById(ids).forEach(t -> byId.put(t.getId(), t));
        return ids.stream().map(byId::get).toList();
    }

    /**
     * What comes next: a title fight when it's the fight's turn and someone active holds a title, with the
     * title that will come back and who defends it (the same one {@link #announceAs} draws).
     */
    @Transactional(readOnly = true)
    public NextTournamentDto next(Long leagueId) {
        access.requireLeague(leagueId);
        Long titleId = fightTurn(leagueId) ? fightable(leagueId).stream().findFirst().orElse(null) : null;
        if (titleId == null) return new NextTournamentDto("new", nextAt(leagueId), null, null, null);
        return new NextTournamentDto("fight", nextAt(leagueId), titleId, titles.findById(titleId).orElseThrow().getName(),
                currentHolders(leagueId, true).get(titleId));
    }

    /**
     * When the next tournament starts: a day after the last one ended (announced an hour before that),
     * unless one is open (a Challenge too) or it's overdue.
     */
    private Instant nextAt(Long leagueId) {
        if (tournaments.hasOpen(leagueId) || seasons.findByLeagueIdAndCurrentTrue(leagueId).isEmpty()) return null;
        return jdbc.sql("""
                select ended_at from tournaments where league_id = :l and format <> 'challenge'
                order by created_at desc, id desc limit 1""")
                .param("l", leagueId).query((rs, n) -> rs.getTimestamp(1) == null ? null : rs.getTimestamp(1).toInstant())
                .optional().map(ended -> ended.plus(TournamentEngine.NEXT_AFTER).plus(TournamentEngine.JOIN_WINDOW))
                // Overdue (the job couldn't announce it): no countdown, the admin announces one.
                .filter(at -> at.isAfter(clock.instant())).orElse(null);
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
                select h.title_id, t.name, h.user_id, h.tournament_id, h.since, h.until, h.defences, t.frame
                from title_holds h join titles t on t.id = h.title_id
                where h.league_id = :league
                order by (h.until is null) desc, h.since desc, h.id desc""")
                .param("league", leagueId)
                .query((rs, n) -> new TitleHoldDto(rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getLong(4),
                        rs.getTimestamp(5).toInstant(),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(), rs.getInt(7),
                        FrameDto.of(rs.getString(2), rs.getString(8))))
                .list();
    }

    // ------------------------------------------------------------------ admin writes

    /**
     * The admin announces the next tournament (user decisions 2026-12-17): always a surprise, its title
     * drawn and its format too, never the format of the tournament before it; entries stay open until the
     * admin starts it.
     */
    @Transactional
    public TournamentDto announce(Long leagueId, AuthUser admin) {
        access.requireLeague(leagueId);
        return dto(announceAs(leagueId, admin.id(), List.of(), null));
    }

    /**
     * The admin doesn't wait out the break (owner 2026-12-30): the next tournament is announced now, as
     * Arena would have announced it by itself. The last one's players are in again, and it starts by itself
     * an hour later unless the admin starts it sooner. The job still set for the end of the break finds a
     * newer tournament and does nothing.
     */
    @Transactional
    public TournamentDto announceNow(Long leagueId, AuthUser admin) {
        access.requireLeague(leagueId);
        List<Long> again = jdbc.sql("""
                select id from tournaments where league_id = :l and format <> 'challenge'
                order by created_at desc, id desc limit 1""")
                .param("l", leagueId).query(Long.class).optional().map(last -> playersOf(leagueId, last)).orElse(List.of());
        return dto(announceAs(leagueId, admin.id(), again, clock.instant().plus(TournamentEngine.JOIN_WINDOW)));
    }

    /** A tournament's players who are still active members of the league, in the order they joined. */
    private List<Long> playersOf(Long leagueId, Long tournamentId) {
        return jdbc.sql("""
                select e.user_id from tournament_entries e join league_members m on m.league_id = :l and m.user_id = e.user_id and m.active
                where e.tournament_id = :t order by e.joined_at, e.user_id""")
                .param("l", leagueId).param("t", tournamentId).query(Long.class).list();
    }

    /**
     * The next tournament, announced by Arena a day after one ended (the job TournamentEngine.scheduleNext
     * set up). Its players are in again (they can leave). Nothing happens if the league has an open
     * tournament, a newer one was announced since, or it has no current season.
     */
    @Job(name = "Next tournament: announce", retries = 3)
    @Transactional
    public void announceNext(Long leagueId, Long endedId) {
        Tournament ended = tournaments.findById(endedId).orElse(null);
        if (ended == null || ended.isOpen() || tournaments.hasOpen(leagueId) || seasons.findByLeagueIdAndCurrentTrue(leagueId).isEmpty()) return;
        boolean newer = jdbc.sql("select exists (select 1 from tournaments where league_id = :l and id > :t and format <> 'challenge')")
                .param("l", leagueId).param("t", endedId).query(Boolean.class).single();
        if (newer) return;
        List<Long> again = playersOf(leagueId, endedId);
        // It starts by itself an hour later with whoever is in (owner 2026-12-18: automatic).
        announceAs(leagueId, null, again, clock.instant().plus(TournamentEngine.JOIN_WINDOW));
    }

    /** startsAt: when it starts by itself; null: the admin starts it. */
    private Tournament announceAs(Long leagueId, Long actorId, List<Long> entrants, Instant startsAt) {
        League league = access.requireLeague(leagueId);
        Season season = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_SEASON", "This league has no current season."));
        if (tournaments.hasOpen(leagueId)) {
            throw ApiException.conflict("TOURNAMENT_OPEN", "Finish or cancel the current tournament first.");
        }
        Instant now = clock.instant();

        // Never a title that's on the line in a Challenge right now: two tournaments can't both award it.
        Set<Long> inPlay = inPlay(leagueId);
        List<Long> pool = jdbc.sql("select id from titles where game_id = :g and retired_at is null order by id")
                .param("g", league.getGameId()).query(Long.class).list().stream().filter(id -> !inPlay.contains(id)).toList();
        Map<Long, Long> holders = currentHolders(leagueId, true);
        Set<Long> playedFor = new HashSet<>(jdbc.sql("""
                select distinct title_id from tournaments where league_id = :league and status <> 'cancelled'""")
                .param("league", leagueId).query(Long.class).list());
        List<Long> held = fightable(leagueId);
        Long titleId = draw.draw(pool, held, playedFor, fightTurn(leagueId));
        if (titleId == null) throw ApiException.conflict("NO_TITLES", "This game has no titles to play for.");
        // Always a surprise, and never the format just played.
        String last = jdbc.sql("select format from tournaments where league_id = :l and format <> 'challenge' order by created_at desc, id desc limit 1")
                .param("l", leagueId).query(String.class).optional().orElse(null);
        List<String> formats = Bracket.FORMATS.stream().filter(f -> !f.equals(last)).toList();
        String format = formats.get(random.nextInt(formats.size()));

        Tournament t = new Tournament();
        t.setLeagueId(leagueId);
        t.setSeasonId(season.getId());
        t.setTitleId(titleId);
        t.setDefenderUserId(holders.get(titleId));
        // No card on the line any more: cards come out of the packs its players get when it ends.
        t.setFormat(format);
        t.setCreatedBy(actorId);
        t.setCreatedAt(now);
        t.setStartsAt(startsAt);
        tournaments.save(t);
        modules.find(league.getGameId()).ifPresent(m -> m.onTournamentCreated(t.getId()));
        if (startsAt != null) engine.scheduleStart(t);
        // The holder defends: they're in without asking. A tournament after another: its players again.
        Set<Long> in = new java.util.LinkedHashSet<>();
        if (t.getDefenderUserId() != null) in.add(t.getDefenderUserId());
        in.addAll(entrants);
        for (Long user : in) addEntry(t.getId(), user, now);
        record(t, actorId, "tournament.announced");
        pushes.announced(t, actorId);
        // Its power-up's holder, if they aren't in it already, is told so only they know (owner, 2026-12-18:
        // nobody learns who holds a card, so they're never dragged in; skip it and the champion's pack has it).
        cards.ofTitle(leagueId, titleId).ifPresent(card -> {
            Long h = cards.activeHolder(leagueId, card.id());
            if (h != null && !in.contains(h) && !h.equals(actorId)) pushes.cardAtStake(t, card.name(), h);
        });
        return t;
    }

    @Transactional
    public TournamentDto start(Long leagueId, Long id, AuthUser admin) {
        Tournament t = lock(leagueId, id);
        requireNoChallenge(t);
        requireStatus(t, Tournament.ANNOUNCED, "Only an announced tournament can start.");
        List<Long> players = entrants(t.getId());
        if (players.size() < 2) {
            throw ApiException.conflict("TOO_FEW_PLAYERS", "At least two players must join first.");
        }
        begin(t, players, admin.id());
        return dto(t);
    }

    /**
     * Starts a live tournament over (owner 2027-01-01: the open Lucky Lives on its new rules, "with a new hand
     * and everything"): the same title and players, its games made again with new roles, hands and, in Lucky
     * Lives, new dice. Only while nobody has played a game in it, so no result is ever lost.
     */
    @Transactional
    public TournamentDto restart(Long leagueId, Long id, AuthUser admin) {
        Tournament t = lock(leagueId, id);
        requireNoChallenge(t);
        requireStatus(t, Tournament.LIVE, "Only a live tournament can start over.");
        if (engine.view(id).stream().anyMatch(v -> !v.matchIds().isEmpty())) {
            throw ApiException.conflict("ALREADY_PLAYED", "A game has been played in it, so it can't start over.");
        }
        List<Long> players = entrants(t.getId());
        engine.clear(t);
        t.setStartedAt(clock.instant());
        engine.generate(t, players);
        record(t, admin, "tournament.restarted");
        pushes.restarted(t, players, admin.id());
        return dto(t);
    }

    /**
     * A player throws their three dice in Lucky Lives: their lives are drawn now, not before (owner 2027-01-01).
     * Asking again answers the same, so a throw whose answer got lost is never a second chance.
     */
    @Transactional
    public TournamentDto rollLives(Long leagueId, Long id, AuthUser user) {
        Tournament t = lock(leagueId, id);
        if (!Bracket.LUCKY_LIVES.equals(t.getFormat())) {
            throw ApiException.conflict("NO_LIVES", "Lives are only rolled in Lucky Lives.");
        }
        requireStatus(t, Tournament.LIVE, "Lives are rolled once the tournament is live.");
        if (!entrants(t.getId()).contains(user.id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_IN_TOURNAMENT", "You're not in this tournament.");
        }
        if (engine.rollLives(t, user.id())) record(t, user, "tournament.rolled");
        return dto(t);
    }

    /**
     * The Joust (owner 2027-01-02): a player calls their one Charge on a game of the last round, before they have
     * seen their heroes for it. Whoever wins that game takes a win from the loser too. Both players know.
     */
    @Transactional
    public TournamentDto charge(Long leagueId, Long id, Long seriesId, AuthUser user) {
        Tournament t = lock(leagueId, id);
        requireStatus(t, Tournament.LIVE, "This tournament isn't being played right now.");
        List<SeriesView> all = engine.view(id);
        SeriesView v = all.stream().filter(x -> x.series().getId().equals(seriesId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Tournament match"));
        TournamentSeries s = v.series();
        if (!user.id().equals(s.getPlayer1Id()) && !user.id().equals(s.getPlayer2Id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "Only its two players can charge.");
        }
        if (!TournamentSeries.JOUST.equals(s.getStage())) throw ApiException.conflict("NO_CHARGE_HERE", "You can only charge in the last round of The Joust.");
        if (v.decided()) throw ApiException.conflict("SERIES_DECIDED", "This one is already decided.");
        // Asked again (the answer got lost): it's on already.
        if (user.id().equals(v.chargedBy())) return dto(t);
        if (v.chargedBy() != null) throw ApiException.conflict("ALREADY_CHARGED", "This game has a Charge on it already.");
        if (all.stream().anyMatch(x -> user.id().equals(x.chargedBy()))) throw ApiException.conflict("CHARGE_USED", "You've used your Charge.");
        if (!engine.charge(seriesId, user.id())) throw ApiException.conflict("HEROES_SEEN", "You've seen your heroes for this one, so it's too late to charge.");
        record(t, user, "tournament.charged");
        pushes.charged(t, user.id(), user.id().equals(s.getPlayer1Id()) ? s.getPlayer2Id() : s.getPlayer1Id());
        return dto(t);
    }

    /**
     * An announced tournament's start time came (the job TournamentEngine.scheduleStart set up): it starts
     * with whoever is in. Fewer than two, started or cancelled meanwhile, or its time moved: nothing; the
     * admin can still start or cancel it.
     */
    @Job(name = "Tournament: start", retries = 3)
    @Transactional
    public void autoStart(Long leagueId, Long id) {
        Tournament t = tournaments.lock(id, leagueId).orElse(null);
        if (t == null || !Tournament.ANNOUNCED.equals(t.getStatus()) || t.getStartsAt() == null || t.getStartsAt().isAfter(clock.instant())) return;
        List<Long> players = entrants(id);
        if (players.size() < 2) return;
        begin(t, players, null);
    }

    private void begin(Tournament t, List<Long> players, Long actorId) {
        t.setStatus(Tournament.LIVE);
        t.setStartedAt(clock.instant());
        playInCurrentSeason(t);
        engine.generate(t, players);
        record(t, actorId, "tournament.started");
        pushes.started(t, players, actorId);
    }

    /** A season may have ended since it was announced; its matches count for the one it's played in. */
    private void playInCurrentSeason(Tournament t) {
        seasons.findByLeagueIdAndCurrentTrue(t.getLeagueId()).ifPresent(s -> t.setSeasonId(s.getId()));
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
        if (Bracket.CHALLENGE.equals(t.getFormat())) giveChallengeBack(t);
        record(t, admin, "tournament.cancelled");
        pushes.cancelled(t, entrants(t.getId()), admin.id());
        engine.scheduleNext(t);
        return dto(t);
    }

    // ------------------------------------------------------------------ challenges (PLAN.md 3.9, phase 5)

    /**
     * Why this player can't call a Challenge now, or null: it needs a current season, a title of their own
     * to put on the line, and no other Challenge of theirs on. cardTitleId: the title the Challenge card
     * belongs to, which can't be the one on the line (owner 2026-12-18: its card is used up by the
     * Challenge, so the holder would win a title with nothing in it; it has to be another title, so both
     * play for a title and its power card). A tournament being open doesn't stop it: a Challenge runs
     * beside it.
     */
    public String whyNoChallenge(Long leagueId, Long userId, Long cardTitleId) {
        if (seasons.findByLeagueIdAndCurrentTrue(leagueId).isEmpty()) return "There's no season on.";
        if (inOpenChallenge(leagueId, userId)) return "You're in a Challenge already.";
        if (stakeable(leagueId, userId, cardTitleId).isEmpty()) return "You need another title to put on the line.";
        return null;
    }

    /**
     * The titles you could challenge for: each held now by another active member who isn't in a Challenge,
     * and not being played for in a tournament that's open.
     */
    public List<TitleHoldDto> challengeable(Long leagueId, Long userId) {
        Set<Long> inPlay = inPlay(leagueId);
        return holds(leagueId).stream().filter(h -> h.until() == null && !h.userId().equals(userId)
                && !inPlay.contains(h.titleId())
                && members.existsByLeagueIdAndUserIdAndActiveTrue(leagueId, h.userId())
                && !inOpenChallenge(leagueId, h.userId())).toList();
    }

    /** The titles on the line in the league's open tournaments, a Challenge's two included. */
    private Set<Long> inPlay(Long leagueId) {
        return new HashSet<>(jdbc.sql("""
                select title_id from tournaments where league_id = :l and status in ('announced', 'live')
                union
                select stake_title_id from tournaments where league_id = :l and status in ('announced', 'live') and stake_title_id is not null""")
                .param("l", leagueId).query(Long.class).list());
    }

    /**
     * The titles a player holds that could go on the line in a Challenge: theirs now, not being played for,
     * and never the Challenge card's own title (cardTitleId; null: no such title).
     */
    private List<Long> stakeable(Long leagueId, Long userId, Long cardTitleId) {
        Set<Long> inPlay = inPlay(leagueId);
        return jdbc.sql("select title_id from title_holds where league_id = :l and user_id = :u and until is null order by title_id")
                .param("l", leagueId).param("u", userId).query(Long.class).list().stream()
                .filter(id -> !inPlay.contains(id) && !id.equals(cardTitleId)).toList();
    }

    /** The title the card that called this Challenge belongs to: never the one on the line. */
    private Long calledWith(Tournament t) {
        return jdbc.sql("""
                select c.title_id from card_plays p join cards c on c.id = p.card_id
                where p.tournament_id = :t and p.effect = 'challenge' order by p.id limit 1""")
                .param("t", t.getId()).query(Long.class).optional().orElse(null);
    }

    private boolean inOpenChallenge(Long leagueId, Long userId) {
        return jdbc.sql("""
                select exists (select 1 from tournaments t join tournament_entries e on e.tournament_id = t.id
                where t.league_id = :l and t.format = 'challenge' and t.status in ('announced', 'live') and e.user_id = :u)""")
                .param("l", leagueId).param("u", userId).query(Boolean.class).single();
    }

    /**
     * A Challenge (the Challenge card; owner 2026-12-18): a tournament of its own beside whatever is open,
     * the challenger against the title's holder in one best of 5, played without cards. Both titles are on
     * the line, each with its power card: the holder's, and one of the challenger's that the holder picks
     * (never the Challenge card's own title, cardTitleId). With one title to pick
     * from it's live at once; otherwise it waits (announced) for the holder, a day at most. The holder
     * defends and can't back out. The caller checks the card. Returns it.
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Tournament challenge(Long leagueId, Long titleId, Long challengerId, Long cardTitleId) {
        League league = access.requireLeague(leagueId);
        // The season's lock also keeps two Challenges in a league from being called at the same moment.
        Season season = seasons.lockCurrent(leagueId)
                .orElseThrow(() -> ApiException.conflict("NO_SEASON", "There's no season on."));
        String why = whyNoChallenge(leagueId, challengerId, cardTitleId);
        if (why != null) throw ApiException.conflict("CANT_CHALLENGE", why);
        Long holder = currentHolders(leagueId, true).get(titleId);
        if (holder == null) throw ApiException.badRequest("NOT_HELD", "Nobody holds that title now.");
        if (holder.equals(challengerId)) throw ApiException.badRequest("YOUR_TITLE", "That title is already yours.");
        if (inPlay(leagueId).contains(titleId)) throw ApiException.conflict("TITLE_IN_PLAY", "That title is being played for already.");
        if (inOpenChallenge(leagueId, holder)) throw ApiException.conflict("IN_A_CHALLENGE", "They're in a Challenge already.");
        List<Long> stakes = stakeable(leagueId, challengerId, cardTitleId);
        Instant now = clock.instant();
        Tournament t = new Tournament();
        t.setLeagueId(leagueId);
        t.setSeasonId(season.getId());
        t.setTitleId(titleId);
        t.setDefenderUserId(holder);
        t.setFormat(Bracket.CHALLENGE);
        t.setCreatedBy(challengerId);
        t.setCreatedAt(now);
        // One title to pick from: nothing to ask. More: the holder picks, and it waits for them.
        if (stakes.size() == 1) t.setStakeTitleId(stakes.get(0));
        else t.setStakeDueAt(now.plus(TournamentEngine.STAKE_WINDOW));
        tournaments.save(t);
        modules.find(league.getGameId()).ifPresent(m -> m.onTournamentCreated(t.getId()));
        addEntry(t.getId(), challengerId, now);
        addEntry(t.getId(), holder, now.plusMillis(1));
        if (t.getStakeTitleId() != null) {
            beginChallenge(t, challengerId);
        } else {
            engine.scheduleStake(t);
            record(t, challengerId, "tournament.announced");
            pushes.stakeAsked(t, challengerId, holder);
        }
        return t;
    }

    /** The holder picks which of the challenger's titles they play for, and the Challenge is on. */
    @Transactional
    public TournamentDto stake(Long leagueId, Long id, Long titleId, AuthUser user) {
        Tournament t = lock(leagueId, id);
        if (!awaitingStake(t)) throw ApiException.conflict("WRONG_STATUS", "There's nothing to pick here.");
        if (!user.id().equals(t.getDefenderUserId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_THE_HOLDER", "Only the title's holder picks.");
        }
        if (!stakeable(leagueId, t.getCreatedBy(), calledWith(t)).contains(titleId)) throw ApiException.badRequest("NOT_A_CHOICE", "Pick one of their titles.");
        t.setStakeTitleId(titleId);
        beginChallenge(t, user.id());
        return dto(t);
    }

    /**
     * The holder's day to pick ran out (the job TournamentEngine.scheduleStake set up): Arena draws one of
     * the challenger's titles and the Challenge is on. Picked, started or cancelled meanwhile: nothing. The
     * challenger has no title left to put on the line: it's called off, and the card goes back.
     */
    @Job(name = "Challenge: draw the stake", retries = 3)
    @Transactional
    public void drawStake(Long leagueId, Long id) {
        Tournament t = tournaments.lock(id, leagueId).orElse(null);
        if (t == null || !awaitingStake(t)) return;
        List<Long> stakes = stakeable(leagueId, t.getCreatedBy(), calledWith(t));
        if (stakes.isEmpty()) {
            t.setStatus(Tournament.CANCELLED);
            t.setEndedAt(clock.instant());
            giveChallengeBack(t);
            record(t, (Long) null, "tournament.cancelled");
            return;
        }
        t.setStakeTitleId(stakes.get(random.nextInt(stakes.size())));
        beginChallenge(t, null);
    }

    private static boolean awaitingStake(Tournament t) {
        return Bracket.CHALLENGE.equals(t.getFormat()) && Tournament.ANNOUNCED.equals(t.getStatus()) && t.getStakeTitleId() == null;
    }

    /** Both titles are known: the Challenge is live, and its one match is made. */
    private void beginChallenge(Tournament t, Long actorId) {
        t.setStatus(Tournament.LIVE);
        t.setStartedAt(clock.instant());
        t.setStakeDueAt(null);
        playInCurrentSeason(t);
        engine.generate(t, List.of(t.getCreatedBy(), t.getDefenderUserId()));
        record(t, actorId, "tournament.started");
        pushes.challenged(t, t.getCreatedBy(), t.getDefenderUserId());
    }

    /**
     * A Challenge was called off: the card that called it wasn't used after all. Its play is forgotten, and
     * the challenger holds it again unless it has gone to someone else since.
     */
    private void giveChallengeBack(Tournament t) {
        record Played(Long cardId, Long userId) {
        }
        Played played = jdbc.sql("select card_id, user_id from card_plays where tournament_id = :t and effect = 'challenge' order by id limit 1")
                .param("t", t.getId()).query((rs, n) -> new Played(rs.getLong(1), rs.getLong(2))).optional().orElse(null);
        jdbc.sql("delete from card_plays where tournament_id = :t and effect = 'challenge'").param("t", t.getId()).update();
        if (played != null && cards.holder(t.getLeagueId(), played.cardId()).isEmpty()) {
            cards.giveBack(t.getLeagueId(), t.getId(), played.cardId(), played.userId());
        }
    }

    /** A Challenge is between the two of them: nobody joins it, leaves it or starts it by hand. */
    private static void requireNoChallenge(Tournament t) {
        if (Bracket.CHALLENGE.equals(t.getFormat())) throw ApiException.conflict("A_CHALLENGE", "A Challenge is between the two of them.");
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
        requireNoChallenge(t);
        // Open until the admin starts it (user decision 2026-12-17: no entry deadline).
        requireStatus(t, Tournament.ANNOUNCED, "Entries are closed: the tournament has started or ended.");
    }

    /** The players in the order they joined (the engine's entry order). */
    List<Long> entrantsOf(Long tournamentId) {
        return entrants(tournamentId);
    }

    /** Title id -> current holder in the league; activeOnly keeps holders who are still active members. */
    /** How many tournaments for a new title come before each title fight (owner 2026-12-19; until then they took turns). */
    static final int NEW_BEFORE_A_FIGHT = 3;

    /**
     * Three new titles, then a title fight (PLAN.md 3.9): it's a title fight's turn when the league's last
     * three tournaments (cancelled ones and challenges skipped) were all for a new title, i.e. had no
     * defender. So new titles, and the power cards that come with them, keep arriving. A fight's turn with
     * no title to fight for is a new title, and the turn stays.
     */
    boolean fightTurn(Long leagueId) {
        List<Boolean> last = jdbc.sql("""
                select defender_user_id is null from tournaments where league_id = :l and status <> 'cancelled' and format <> 'challenge'
                order by created_at desc, id desc limit :n""")
                .param("l", leagueId).param("n", NEW_BEFORE_A_FIGHT).query(Boolean.class).list();
        return last.size() == NEW_BEFORE_A_FIGHT && !last.contains(false);
    }

    /** The titles a title fight can be for, the next one first: never one on the line in a Challenge. */
    private List<Long> fightable(Long leagueId) {
        Set<Long> inPlay = inPlay(leagueId);
        return heldByWait(leagueId).stream().filter(id -> !inPlay.contains(id)).toList();
    }

    /**
     * Titles held now by active members, the one that has gone longest without being on the line first:
     * since it was won, or since its latest tournament (cancelled ones skipped), whichever is later. A
     * title won in the latest tournament isn't fought for in the very next one (owner 2026-12-18: its
     * champion doesn't defend it straight away); with none left, the next one is a new title.
     */
    List<Long> heldByWait(Long leagueId) {
        return jdbc.sql("""
                select h.title_id from title_holds h
                where h.league_id = :l and h.until is null
                  and exists (select 1 from league_members m where m.league_id = h.league_id and m.user_id = h.user_id and m.active)
                  and h.title_id is distinct from (select t.title_id from tournaments t where t.league_id = h.league_id
                      and t.status = 'finished' and t.format <> 'challenge' order by t.ended_at desc, t.id desc limit 1)
                order by greatest(h.since, coalesce((select max(t.created_at) from tournaments t
                    where t.league_id = h.league_id and t.title_id = h.title_id and t.status <> 'cancelled'), h.since)), h.title_id""")
                .param("l", leagueId).query(Long.class).list();
    }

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
                select tournament_id, user_id, joined_at, lives from tournament_entries
                where tournament_id in (:t) order by joined_at, user_id""")
                .param("t", tournamentIds)
                .query(rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new EntryDto(rs.getLong(2), rs.getTimestamp(3).toInstant(), (Integer) rs.getObject(4), null, null));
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

    /** A Challenge's other title on the line, and what the holder picks from while it isn't picked. */
    private TournamentDtos.StakeDto stake(Tournament t) {
        if (!Bracket.CHALLENGE.equals(t.getFormat())) return null;
        List<Long> choices = awaitingStake(t) ? stakeable(t.getLeagueId(), t.getCreatedBy(), calledWith(t)) : List.of();
        List<Long> ids = new ArrayList<>(choices);
        if (t.getStakeTitleId() != null) ids.add(t.getStakeTitleId());
        Map<Long, String> names = new HashMap<>();
        titles.findAllById(ids).forEach(title -> names.put(title.getId(), title.getName()));
        return new TournamentDtos.StakeDto(t.getCreatedBy(), t.getStakeTitleId(),
                t.getStakeTitleId() == null ? null : names.getOrDefault(t.getStakeTitleId(), ""),
                choices.stream().map(id -> new TournamentDtos.StakeChoiceDto(id, names.getOrDefault(id, ""))).toList(), t.getStakeDueAt());
    }

    /**
     * The DTOs for many tournaments in four queries whatever their number (titles, series, played
     * matches, entries), in the given order.
     */
    private List<TournamentDto> dtos(List<Tournament> list) {
        if (list.isEmpty()) return List.of();
        List<Long> ids = list.stream().map(Tournament::getId).toList();
        Map<Long, CardRefDto> cardRefs = cards.refs();
        Map<Long, String> titleNames = new HashMap<>();
        titles.findAllById(list.stream().map(Tournament::getTitleId).distinct().toList())
                .forEach(title -> titleNames.put(title.getId(), title.getName()));
        Map<Long, List<SeriesView>> views = engine.viewAll(ids);
        Map<Long, List<EntryDto>> entries = entries(ids);
        // Lucky Lives: what each player has left, counted from the games played.
        for (Tournament t : list) {
            List<EntryDto> in = entries.get(t.getId());
            if (!Bracket.LUCKY_LIVES.equals(t.getFormat()) || in == null) continue;
            Map<Long, Integer> dealt = new HashMap<>();
            in.stream().filter(e -> e.lives() != null).forEach(e -> dealt.put(e.userId(), e.lives()));
            Map<Long, Bracket.Lives> now = new HashMap<>();
            TournamentEngine.lives(in.stream().map(EntryDto::userId).toList(), dealt, views.getOrDefault(t.getId(), List.of()))
                    .forEach(l -> now.put(l.player(), l));
            // Who hasn't thrown their dice yet has nothing to count.
            entries.put(t.getId(), in.stream().map(e -> e.lives() == null ? e : new EntryDto(e.userId(), e.joinedAt(), e.lives(), now.get(e.userId()).left(),
                    now.get(e.userId()).outInRound())).toList());
        }
        return list.stream().map(t -> {
            List<SeriesDto> series = views.getOrDefault(t.getId(), List.of()).stream().map(v -> {
                TournamentSeries s = v.series();
                List<SeriesGameDto> games = new ArrayList<>();
                int shown = v.decided() ? v.matchIds().size() : v.game();
                for (int g = 1; g <= shown; g++) {
                    games.add(new SeriesGameDto(g, g <= v.roles().size() ? v.roles().get(g - 1) : null, g <= v.matchIds().size() ? v.matchIds().get(g - 1) : null));
                }
                // role: the game being played now (game 1's until then; the last game's once it's decided).
                String role = v.decided() ? (v.roles().isEmpty() ? s.getRole() : v.roles().get(Math.min(v.roles().size(), Math.max(1, v.matchIds().size())) - 1)) : v.currentRole();
                return new SeriesDto(s.getId(), s.getStage(), s.getRound(), s.getSlot(), role, s.getPlayer1Id(),
                        s.getPlayer2Id(), s.getWinsNeeded(), s.getHeadStart1(), s.getHeadStart2(), v.wins1(), v.wins2(),
                        v.score1(), v.score2(), v.winnerId(), v.matchIds(), games, v.chargedBy(), v.seenBy());
            }).toList();
            return new TournamentDto(t.getId(), t.getLeagueId(), t.getSeasonId(), t.getTitleId(),
                    titleNames.getOrDefault(t.getTitleId(), ""), t.getDefenderUserId(), t.getFormat(), t.getStatus(),
                    t.getJoinBy(), t.getStartsAt(), t.getChampionUserId(), entries.getOrDefault(t.getId(), List.of()),
                    t.getCreatedAt(), t.getStartedAt(), t.getEndedAt(), series,
                    t.getCardOnLine() == null ? null : cardRefs.get(t.getCardOnLine()), stake(t));
        }).toList();
    }
}
