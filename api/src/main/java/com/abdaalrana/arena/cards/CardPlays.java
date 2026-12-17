package com.abdaalrana.arena.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.cards.CardEffects.PlayContext;
import com.abdaalrana.arena.cards.CardPlayDtos.CardPlayDto;
import com.abdaalrana.arena.cards.CardPlayDtos.CardStateDto;
import com.abdaalrana.arena.cards.CardPlayDtos.IncomingDto;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.SeriesCardsDto;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.notifications.Notifier;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.tournaments.TournamentRepository;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;
import com.abdaalrana.arena.tournaments.TournamentService;
import com.abdaalrana.arena.tournaments.TitleRematches;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeOptionsDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChallengeTargetDto;
import com.abdaalrana.arena.cards.CardPlayDtos.RematchDto;

/**
 * Playing power cards (PLAN.md 3.9; user decisions 2026-12-17). Core owns the rules: you hold the card;
 * its cooldown; one card a game; the moment (before you pick your hero); a Ward stops the next card on
 * you; Freeze and Mirror answer a card played on you. The game module does the card's effect.
 */
@Service
public class CardPlays {

    /** Cards played on the other player: they can be answered, and a Ward stops them. */
    static final Set<String> TARGETED = Set.of("peek", "steal", "sabotage", "copycat", "swap", "taunt", "call", "veto");
    /** What Mirror can bounce (not the role cards: those change the game for both). */
    static final Set<String> MIRRORABLE = Set.of("peek", "steal", "sabotage", "copycat", "swap", "taunt");
    static final Set<String> TAKES_A_HERO = Set.of("steal", "copycat", "sabotage");

    private final JdbcClient jdbc;
    private final Clock clock;
    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository seriesRepo;
    private final TournamentEngine engine;
    private final List<CardEffects> modules;
    private final EventLog events;
    private final Notifier notifier;
    private final TournamentService tournamentService;
    private final TitleRematches rematches;

    public CardPlays(JdbcClient jdbc, Clock clock, TournamentRepository tournaments, TournamentSeriesRepository seriesRepo,
            TournamentEngine engine, List<CardEffects> modules, EventLog events, Notifier notifier, TournamentService tournamentService,
            TitleRematches rematches) {
        this.tournamentService = tournamentService;
        this.rematches = rematches;
        this.jdbc = jdbc;
        this.clock = clock;
        this.tournaments = tournaments;
        this.seriesRepo = seriesRepo;
        this.engine = engine;
        this.modules = modules;
        this.events = events;
        this.notifier = notifier;
    }

    record Card(Long id, String key, String name, String cooldown) {
    }

    /** A game being played: its tournament, series, view and the two players from one side. */
    record Game(Tournament t, TournamentSeries s, SeriesView v, Long me, Long opponent) {

        int number() {
            return v.game();
        }
    }

    // ------------------------------------------------------------------ playing

    @Transactional
    public PlayResultDto play(Long leagueId, Long seriesId, String key, PlayRequest req, Long userId) {
        Card card = card(leagueId, key);
        if ("recharge".equals(key) || "challenge".equals(key)) {
            throw ApiException.conflict("NOT_IN_A_GAME", "This one isn't played in a game.");
        }
        if ("freeze".equals(key) || "mirror".equals(key)) {
            throw ApiException.conflict("ANSWER_ONLY", "Play it when a card lands on you.");
        }
        Game g = game(leagueId, seriesId, userId);
        lockSeries(seriesId);
        requireHolds(leagueId, card.id(), userId);
        String why = whyNot(g, card, userId);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        CardEffects fx = effects(leagueId);
        int game = g.number();
        boolean targeted = TARGETED.contains(key);
        if (TAKES_A_HERO.contains(key) && fx.unpicked(seriesId, g.opponent(), game) == 0) {
            throw ApiException.conflict("CANT_PLAY", "They have no hero left to take.");
        }
        if (targeted && wardUp(seriesId, game, g.opponent(), userId)) {
            String summary = name(g.opponent()) + "'s Ward stopped " + name(userId) + "'s " + card.name() + ".";
            Long id = insert(leagueId, card.id(), userId, g.opponent(), g, g.number(), key, "blocked", null, null, summary, null);
            after(g, userId, g.opponent(), name(userId) + " played " + card.name(), summary);
            return new PlayResultDto(id, "blocked", summary);
        }
        String snapshot = targeted ? fx.snapshot(seriesId, game) : null;
        PlayContext ctx = new PlayContext(leagueId, g.t().getId(), seriesId, game, userId, g.opponent(),
                req == null ? null : req.position(), req == null ? null : req.role(), req == null ? null : req.heroId());
        String summary = fx.apply(key, ctx);
        // A Redo takes the series back a game: it's that game's card.
        int at = "redo".equals(key) ? game - 1 : game;
        Long id = insert(leagueId, card.id(), userId, targeted ? g.opponent() : null, g, at, key, "applied", null, null, summary, snapshot);
        after(g, userId, targeted ? g.opponent() : null, name(userId) + " played " + card.name(), summary);
        return new PlayResultDto(id, "applied", summary);
    }

    /** Freeze (undo it) or Mirror (undo it and play it back) a card just played on you. */
    @Transactional
    public PlayResultDto respond(Long leagueId, Long playId, String key, Long userId) {
        Card card = card(leagueId, key);
        if (!"freeze".equals(key) && !"mirror".equals(key)) throw ApiException.badRequest("VALIDATION", "Only Freeze or Mirror answer a card.");
        Play p = playRow(leagueId, playId);
        if (!userId.equals(p.target()) || !"applied".equals(p.state())) {
            throw ApiException.conflict("CANT_ANSWER", "There's nothing to answer.");
        }
        Game g = game(leagueId, p.seriesId(), userId);
        lockSeries(p.seriesId());
        if (g.number() != p.game()) throw ApiException.conflict("CANT_ANSWER", "That game is over.");
        if ("mirror".equals(key) && !MIRRORABLE.contains(p.effect())) {
            throw ApiException.conflict("CANT_ANSWER", "Mirror can't answer " + cardName(p.cardId()) + ".");
        }
        if (answered(playId)) throw ApiException.conflict("CANT_ANSWER", "It's been answered already.");
        requireHolds(leagueId, card.id(), userId);
        String why = whyNot(g, card, userId);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        CardEffects fx = effects(leagueId);
        fx.restore(p.seriesId(), p.game(), p.snapshot());
        jdbc.sql("update card_plays set state = 'cancelled' where id = :id").param("id", playId).update();
        String summary;
        String snapshot = null;
        String effect = null;
        if ("freeze".equals(key)) {
            summary = name(userId) + " froze " + name(p.userId()) + "'s " + cardName(p.cardId()) + ".";
        } else {
            snapshot = fx.snapshot(p.seriesId(), p.game());
            effect = p.effect();
            fx.apply(effect, new PlayContext(leagueId, g.t().getId(), p.seriesId(), p.game(), userId, p.userId(), null, null, null));
            summary = name(userId) + " bounced " + name(p.userId()) + "'s " + cardName(p.cardId()) + " back with Mirror.";
        }
        Long id = insert(leagueId, card.id(), userId, p.userId(), g, g.number(), effect, "applied", playId, null, summary, snapshot);
        after(g, userId, p.userId(), name(userId) + " answered with " + card.name(), summary);
        return new PlayResultDto(id, "applied", summary);
    }

    /** Recharge: one of your cards is ready again, whatever its cooldown said. Outside a game. */
    @Transactional
    public PlayResultDto recharge(Long leagueId, Long targetCardId, Long userId) {
        Card recharge = card(leagueId, "recharge");
        requireHolds(leagueId, recharge.id(), userId);
        Card target = jdbc.sql("""
                select c.id, c.key, c.name, c.cooldown from cards c join leagues l on l.game_id = c.game_id
                where l.id = :l and c.id = :c""")
                .param("l", leagueId).param("c", targetCardId)
                .query((rs, n) -> new Card(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4))).optional()
                .orElseThrow(() -> ApiException.notFound("Card"));
        if (target.key().equals("recharge")) throw ApiException.badRequest("VALIDATION", "Recharge can't recharge itself.");
        requireHolds(leagueId, target.id(), userId);
        String cool = cooldownReason(leagueId, recharge, userId, null, null);
        if (cool != null) throw ApiException.conflict("CANT_PLAY", cool);
        String summary = name(userId) + " recharged a card.";
        Long id = jdbc.sql("""
                insert into card_plays (league_id, card_id, user_id, state, target_card_id, summary, played_at)
                values (:l, :c, :u, 'applied', :t, :s, :at) returning id""")
                .param("l", leagueId).param("c", recharge.id()).param("u", userId).param("t", target.id())
                .param("s", summary).param("at", Timestamp.from(clock.instant())).query(Long.class).single();
        return new PlayResultDto(id, "applied", target.name() + " is ready again.");
    }

    /**
     * Challenge (phase 5): call out a title's holder to a one-off best of 3 for it, outside tournaments,
     * once a season. Only the title is on the line (owner decision 2026-12-18).
     */
    @Transactional
    public ChallengeResultDto challenge(Long leagueId, Long titleId, Long userId) {
        Card card = card(leagueId, "challenge");
        requireHolds(leagueId, card.id(), userId);
        String cool = cooldownReason(leagueId, card, userId, null, null);
        if (cool != null) throw ApiException.conflict("CANT_PLAY", cool);
        Tournament t = tournamentService.challenge(leagueId, titleId, userId, false);
        TournamentSeries s = seriesRepo.findByTournamentIdOrderByRoundAscSlotAsc(t.getId()).get(0);
        Long holder = t.getDefenderUserId();
        String title = jdbc.sql("select name from titles where id = :t").param("t", titleId).query(String.class).single();
        String summary = name(userId) + " challenged " + name(holder) + " for " + title + ".";
        jdbc.sql("""
                insert into card_plays (league_id, card_id, user_id, target_user_id, tournament_id, series_id, effect, state, summary, played_at)
                values (:l, :c, :u, :tu, :t, :s, 'challenge', 'applied', :sum, :at)""")
                .param("l", leagueId).param("c", card.id()).param("u", userId).param("tu", holder).param("t", t.getId())
                .param("s", s.getId()).param("sum", summary).param("at", Timestamp.from(clock.instant())).update();
        return new ChallengeResultDto(t.getId(), summary);
    }

    /** Who you could challenge now and the rematches you can call, or why not. Only yours. */
    @Transactional(readOnly = true)
    public ChallengeOptionsDto challengeOptions(Long leagueId, Long userId) {
        String closed = tournamentService.whyNoChallenge(leagueId);
        Card card = card(leagueId, "challenge");
        boolean holds = jdbc.sql("select exists (select 1 from card_holds where league_id = :l and card_id = :c and user_id = :u and until is null)")
                .param("l", leagueId).param("c", card.id()).param("u", userId).query(Boolean.class).single();
        String why = !holds ? "You don't hold Challenge." : closed != null ? closed : cooldownReason(leagueId, card, userId, null, null);
        List<ChallengeTargetDto> targets = tournamentService.challengeable(leagueId, userId).stream()
                .map(h -> new ChallengeTargetDto(h.titleId(), h.title(), h.userId(), h.frame())).toList();
        List<RematchDto> mine = rematches.open(leagueId, userId).stream()
                .map(r -> new RematchDto(r.id(), r.titleId(), r.titleName(), r.holderId())).toList();
        return new ChallengeOptionsDto(why, targets, closed, mine);
    }

    // ------------------------------------------------------------------ reading

    /** Your cards in a game: ready or why not, what you played, and a card on you to answer. Only yours. */
    @Transactional
    public SeriesCardsDto state(Long leagueId, Long seriesId, Long userId) {
        Game g = game(leagueId, seriesId, userId);
        int game = g.number();
        List<CardStateDto> mine = new ArrayList<>();
        List<Card> held = held(leagueId, userId);
        for (Card c : held) {
            String why = "recharge".equals(c.key()) ? "Use it from your cards, outside a game."
                    : "challenge".equals(c.key()) ? "Use it from your cards, outside a tournament."
                    : "freeze".equals(c.key()) || "mirror".equals(c.key()) ? answerOnly(g, c, userId) : whyNot(g, c, userId);
            mine.add(new CardStateDto(c.id(), c.key(), why == null, why));
        }
        PlayResultDto myPlay = jdbc.sql("""
                select id, state, summary from card_plays where series_id = :s and game = :g and user_id = :u
                order by id desc limit 1""")
                .param("s", seriesId).param("g", game).param("u", userId)
                .query((rs, n) -> new PlayResultDto(rs.getLong(1), rs.getString(2), rs.getString(3))).optional().orElse(null);
        IncomingDto incoming = null;
        CardEffects fx = effects(leagueId);
        if (myPlay == null && !fx.lockedIn(seriesId, userId, game)) {
            Play p = jdbc.sql("""
                    select id, card_id, user_id, target_user_id, series_id, game, effect, state, snapshot, summary from card_plays
                    where series_id = :s and game = :g and target_user_id = :u and state = 'applied' and response_to is null
                      and not exists (select 1 from card_plays r where r.response_to = card_plays.id)
                    order by id desc limit 1""")
                    .param("s", seriesId).param("g", game).param("u", userId).query(CardPlays::play).optional().orElse(null);
            if (p != null && TARGETED.contains(p.effect())) {
                List<String> answerable = new ArrayList<>();
                for (Card c : held) {
                    boolean fits = c.key().equals("freeze") || (c.key().equals("mirror") && MIRRORABLE.contains(p.effect()));
                    if (fits && whyNot(g, c, userId) == null) answerable.add(c.key());
                }
                Card pc = cardById(p.cardId());
                incoming = new IncomingDto(p.id(), pc.id(), pc.key(), pc.name(), p.userId(), p.summary(), answerable);
            }
        }
        List<String> roles = new ArrayList<>(engine.activeRoles(leagueId));
        roles.removeAll(g.v().roles().stream().filter(Objects::nonNull).toList());
        return new SeriesCardsDto(game, mine, myPlay, incoming, fx.unpicked(seriesId, g.opponent(), game), roles);
    }

    /** Every card played in a tournament (public). */
    @Transactional(readOnly = true)
    public List<CardPlayDto> feed(Long leagueId, Long tournamentId) {
        return jdbc.sql("""
                select p.id, c.key, c.name, c.kind, p.user_id, p.target_user_id, p.series_id, p.game, p.state, p.summary, p.played_at
                from card_plays p join cards c on c.id = p.card_id
                where p.league_id = :l and p.tournament_id = :t order by p.id desc""")
                .param("l", leagueId).param("t", tournamentId)
                .query((rs, n) -> new CardPlayDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5),
                        (Long) rs.getObject(6), (Long) rs.getObject(7), (Integer) rs.getObject(8), rs.getString(9), rs.getString(10),
                        rs.getTimestamp(11).toInstant()))
                .list();
    }

    /** The cards in effect in a game (applied, with an effect), oldest first: the module's Peek and Taunt look here. */
    @Transactional(readOnly = true)
    public List<Effect> effects(Long seriesId, int game) {
        return jdbc.sql("""
                select effect, user_id, target_user_id from card_plays
                where series_id = :s and game = :g and state = 'applied' and effect is not null order by id""")
                .param("s", seriesId).param("g", game)
                .query((rs, n) -> new Effect(rs.getString(1), rs.getLong(2), (Long) rs.getObject(3))).list();
    }

    public record Effect(String effect, Long userId, Long targetUserId) {
    }

    // ------------------------------------------------------------------ rules

    /** Freeze and Mirror are played only as an answer: their reason in your cards is that, or why they couldn't be. */
    private String answerOnly(Game g, Card c, Long userId) {
        String why = whyNot(g, c, userId);
        return why != null ? why : "Play it when a card lands on you.";
    }

    /** Why you can't play this card in this game now, or null when you can. */
    private String whyNot(Game g, Card c, Long userId) {
        CardEffects fx = effects(g.t().getLeagueId());
        int game = g.number();
        if (g.v().decided()) return "This match is over.";
        if (fx.lockedIn(g.s().getId(), userId, game)) return "You've picked your hero for this game.";
        if (playedThisGame(g.s().getId(), game, userId)) return "One card a game.";
        switch (c.key()) {
            case "shield" -> {
                if (g.s().getWinsNeeded() < 2 || !g.v().matchIds().isEmpty() || !userId.equals(g.t().getDefenderUserId())) {
                    return "Only at the start of a match where you defend your title.";
                }
                int head = userId.equals(g.s().getPlayer1Id()) ? g.s().getHeadStart1() : g.s().getHeadStart2();
                if (head + 1 >= g.s().getWinsNeeded()) return "It would win the match without a game.";
            }
            case "redo" -> {
                List<Long> ids = g.v().matchIds();
                if (g.s().getWinsNeeded() < 2 || ids.isEmpty() || userId.equals(winnerOf(ids.get(ids.size() - 1)))) {
                    return "Only before a game that follows one you lost in this match.";
                }
            }
            case "clutch" -> {
                if (!engine.isFinal(g.s())) return "Only in a final.";
            }
            default -> {
            }
        }
        return cooldownReason(g.t().getLeagueId(), c, userId, g.t(), g.s());
    }

    /**
     * Why the card is cooling down, or null. A Recharge on it counts only its plays after the Recharge.
     * tournament / title fight: once a tournament; final: once a final match; week: once in 7 days;
     * season: once in the current season.
     */
    private String cooldownReason(Long leagueId, Card c, Long userId, Tournament t, TournamentSeries s) {
        Instant recharged = jdbc.sql("""
                select max(played_at) from card_plays where league_id = :l and user_id = :u and target_card_id = :c and state = 'applied'""")
                .param("l", leagueId).param("u", userId).param("c", c.id()).query(Instant.class).optional().orElse(null);
        Instant since = recharged == null ? Instant.EPOCH : recharged;
        String scope;
        String why;
        Object value;
        switch (c.cooldown()) {
            case "tournament", "title_fight" -> {
                if (t == null) return null;
                scope = "tournament_id = :v";
                value = t.getId();
                why = "Used this tournament.";
            }
            case "final" -> {
                if (s == null) return null;
                scope = "series_id = :v";
                value = s.getId();
                why = "Used in this final.";
            }
            case "week" -> {
                scope = "played_at > :v";
                value = Timestamp.from(clock.instant().minus(Duration.ofDays(7)));
                why = "Used this week.";
            }
            default -> {
                Instant start = jdbc.sql("select started_at from seasons where league_id = :l and is_current").param("l", leagueId)
                        .query(Instant.class).optional().orElse(Instant.EPOCH);
                scope = "played_at >= :v";
                value = Timestamp.from(start);
                why = "Used this season.";
            }
        }
        boolean used = jdbc.sql("select exists (select 1 from card_plays where league_id = :l and user_id = :u and card_id = :c"
                + " and state in ('applied', 'blocked', 'cancelled') and played_at > :since and " + scope + ")")
                .param("l", leagueId).param("u", userId).param("c", c.id()).param("since", Timestamp.from(since)).param("v", value)
                .query(Boolean.class).single();
        return used ? why : null;
    }

    /** The opponent played Ward this game and no card of yours has met it yet. */
    private boolean wardUp(Long seriesId, int game, Long opponent, Long me) {
        return jdbc.sql("""
                select exists (select 1 from card_plays w where w.series_id = :s and w.game = :g and w.user_id = :o
                  and w.effect = 'ward' and w.state = 'applied'
                  and not exists (select 1 from card_plays b where b.series_id = :s and b.game = :g and b.user_id = :me
                                  and b.state = 'blocked' and b.id > w.id))""")
                .param("s", seriesId).param("g", game).param("o", opponent).param("me", me).query(Boolean.class).single();
    }

    private boolean playedThisGame(Long seriesId, int game, Long userId) {
        return jdbc.sql("select exists (select 1 from card_plays where series_id = :s and game = :g and user_id = :u and state in ('applied', 'blocked'))")
                .param("s", seriesId).param("g", game).param("u", userId).query(Boolean.class).single();
    }

    private boolean answered(Long playId) {
        return jdbc.sql("select exists (select 1 from card_plays where response_to = :p)").param("p", playId).query(Boolean.class).single();
    }

    // ------------------------------------------------------------------ helpers

    private Game game(Long leagueId, Long seriesId, Long userId) {
        TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournaments.findByIdAndLeagueId(s.getTournamentId(), leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
        if (!Tournament.LIVE.equals(t.getStatus())) throw ApiException.conflict("TOURNAMENT_NOT_LIVE", "This tournament isn't being played right now.");
        if (s.getPlayer1Id() == null || s.getPlayer2Id() == null) throw ApiException.conflict("SERIES_NOT_READY", "Who plays this one isn't decided yet.");
        if (!userId.equals(s.getPlayer1Id()) && !userId.equals(s.getPlayer2Id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "Only its two players play cards in it.");
        }
        SeriesView v = engine.view(t.getId()).stream().filter(x -> x.series().getId().equals(seriesId)).findFirst().orElseThrow();
        Long opponent = userId.equals(s.getPlayer1Id()) ? s.getPlayer2Id() : s.getPlayer1Id();
        return new Game(t, s, v, userId, opponent);
    }

    private void lockSeries(Long seriesId) {
        jdbc.sql("select id from tournament_series where id = :s for update").param("s", seriesId).query(Long.class).single();
    }

    private Card card(Long leagueId, String key) {
        return jdbc.sql("""
                select c.id, c.key, c.name, c.cooldown from cards c join leagues l on l.game_id = c.game_id where l.id = :l and c.key = :k""")
                .param("l", leagueId).param("k", key)
                .query((rs, n) -> new Card(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4))).optional()
                .orElseThrow(() -> ApiException.notFound("Card"));
    }

    private Card cardById(Long id) {
        return jdbc.sql("select id, key, name, cooldown from cards where id = :c").param("c", id)
                .query((rs, n) -> new Card(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4))).single();
    }

    private String cardName(Long id) {
        return cardById(id).name();
    }

    private List<Card> held(Long leagueId, Long userId) {
        return jdbc.sql("""
                select c.id, c.key, c.name, c.cooldown from card_holds h join cards c on c.id = h.card_id
                where h.league_id = :l and h.user_id = :u and h.until is null order by c.id""")
                .param("l", leagueId).param("u", userId)
                .query((rs, n) -> new Card(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4))).list();
    }

    private void requireHolds(Long leagueId, Long cardId, Long userId) {
        boolean holds = jdbc.sql("select exists (select 1 from card_holds where league_id = :l and card_id = :c and user_id = :u and until is null)")
                .param("l", leagueId).param("c", cardId).param("u", userId).query(Boolean.class).single();
        if (!holds) throw ApiException.conflict("NOT_YOUR_CARD", "You don't hold that card any more.");
    }

    private Long winnerOf(Long matchId) {
        return jdbc.sql("select winner_id from matches where id = :m").param("m", matchId).query(Long.class).single();
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }

    private CardEffects effects(Long leagueId) {
        String gameId = jdbc.sql("select game_id from leagues where id = :l").param("l", leagueId).query(String.class).single();
        return modules.stream().filter(m -> m.gameId().equals(gameId)).findFirst()
                .orElseThrow(() -> ApiException.conflict("NO_CARDS", "Cards aren't played in this game."));
    }

    private Long insert(Long leagueId, Long cardId, Long userId, Long target, Game g, int game, String effect, String state, Long responseTo,
            Long targetCard, String summary, String snapshot) {
        return jdbc.sql("""
                insert into card_plays (league_id, card_id, user_id, target_user_id, tournament_id, series_id, game, effect, state,
                    response_to, target_card_id, summary, snapshot, played_at)
                values (:l, :c, :u, :tu, :t, :s, :g, :e, :st, :r, :tc, :sum, :snap, :at) returning id""")
                .param("l", leagueId).param("c", cardId).param("u", userId).param("tu", target).param("t", g.t().getId())
                .param("s", g.s().getId()).param("g", game).param("e", effect).param("st", state).param("r", responseTo)
                .param("tc", targetCard).param("sum", summary).param("snap", snapshot).param("at", Timestamp.from(clock.instant()))
                .query(Long.class).single();
    }

    /** Everyone's screens refresh; the player it hit hears about it. */
    private void after(Game g, Long actorId, Long target, String heading, String body) {
        events.record(g.t().getLeagueId(), actorId, "tournament.card", new TournamentChanged(g.t().getId(), g.t().getStatus()));
        if (target != null) notifier.toUsers(List.of(target), heading, body, "/tournaments/" + g.t().getId());
    }

    record Play(Long id, Long cardId, Long userId, Long target, Long seriesId, int game, String effect, String state, String snapshot,
            String summary) {
    }

    private static Play play(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Play(rs.getLong(1), rs.getLong(2), rs.getLong(3), (Long) rs.getObject(4), (Long) rs.getObject(5), rs.getInt(6),
                rs.getString(7), rs.getString(8), rs.getString(9), rs.getString(10));
    }

    private Play playRow(Long leagueId, Long playId) {
        return jdbc.sql("""
                select id, card_id, user_id, target_user_id, series_id, game, effect, state, snapshot, summary from card_plays
                where id = :p and league_id = :l""")
                .param("p", playId).param("l", leagueId).query(CardPlays::play).optional()
                .orElseThrow(() -> ApiException.notFound("Card play"));
    }
}
