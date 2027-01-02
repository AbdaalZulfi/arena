package com.abdaalrana.arena.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.cards.CardPlayDtos.CardPlayDto;
import com.abdaalrana.arena.cards.CardPlayDtos.CardStateDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChoiceDto;
import com.abdaalrana.arena.cards.CardPlayDtos.ChoicesDto;
import com.abdaalrana.arena.cards.CardPlayDtos.GameRuleDto;
import com.abdaalrana.arena.cards.CardPlayDtos.IncomingDto;
import com.abdaalrana.arena.cards.CardPlayDtos.OpponentPlayDto;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayRequest;
import com.abdaalrana.arena.cards.CardPlayDtos.PlayResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.SeriesCardsDto;
import com.abdaalrana.arena.cards.CardPlayDtos.UseResultDto;
import com.abdaalrana.arena.cards.CardPlayDtos.WatchDto;
import com.abdaalrana.arena.cards.power.AnswerPower;
import com.abdaalrana.arena.cards.power.AnswerPower.Answer;
import com.abdaalrana.arena.cards.power.AnswerPower.Incoming;
import com.abdaalrana.arena.cards.power.CardGameState;
import com.abdaalrana.arena.cards.power.CardPower;
import com.abdaalrana.arena.cards.power.CardPowers;
import com.abdaalrana.arena.cards.power.Effects;
import com.abdaalrana.arena.cards.power.Effects.Effect;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.cards.power.OutsideContext;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.cards.power.OutsidePower.Used;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.notifications.Notifier;
import com.abdaalrana.arena.tournaments.Bracket;
import com.abdaalrana.arena.tournaments.SeriesPresence;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.tournaments.TournamentRepository;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;

/**
 * Playing power cards (PLAN.md 3.9; user decisions 2026-12-17). The rules every card shares: you hold
 * it; its cooldown; one card a game, before you pick your hero; a card played on your opponent lands on
 * them, a Ward of theirs stops it, and they can answer it; a card played on the game for both waits for
 * their answer too, and no Ward stops it; an answer is never answered; what it did is recorded, everyone's screens
 * refresh and the player it hit hears about it. What a card does is its power's (cards.power): this
 * class never names a card.
 */
@Service
public class CardPlays {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository seriesRepo;
    private final TournamentEngine engine;
    private final List<CardGameState> states;
    private final CardPowers powers;
    private final EventLog events;
    private final Notifier notifier;
    private final SeriesPresence presence;

    public CardPlays(JdbcClient jdbc, Clock clock, TournamentRepository tournaments, TournamentSeriesRepository seriesRepo,
            TournamentEngine engine, List<CardGameState> states, CardPowers powers, EventLog events, Notifier notifier,
            SeriesPresence presence) {
        this.presence = presence;
        this.jdbc = jdbc;
        this.clock = clock;
        this.tournaments = tournaments;
        this.seriesRepo = seriesRepo;
        this.engine = engine;
        this.states = states;
        this.powers = powers;
        this.events = events;
        this.notifier = notifier;
    }

    /** A card of the deck and its power. */
    record Card(Long id, String key, String name, String cooldown, CardPower power) {
    }

    /** A game being played: its tournament, series and view, the player and their opponent. */
    record Game(Tournament t, TournamentSeries s, SeriesView v, Long me, Long opponent) {

        int number() {
            return v.game();
        }
    }

    // ------------------------------------------------------------------ in a game

    @Transactional
    public PlayResultDto play(Long leagueId, Long seriesId, String key, PlayRequest req, Long userId) {
        Card card = card(leagueId, key);
        if (!(card.power() instanceof GamePower power)) throw notNow(card.power());
        lockSeries(seriesId); // first: the game number read next can't change under it (a game saved, a Redo)
        Game g = game(leagueId, seriesId, userId);
        requireHolds(leagueId, card.id(), userId);
        GameContext ctx = context(g, req);
        String why = whyNot(g, card, ctx);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        // What a card declares (a role, a battle spell) comes with it and is shown while it waits (owner
        // 2026-12-30); a face-down hero is pointed at after the card has landed, and checked then.
        if (power.chosenAsPlayed() && !chosen(power, req)) {
            throw ApiException.badRequest("DECLARE_FIRST", power.declares() ? "Declare it as you play the card." : "Choose it as you play the card.");
        }
        if (chosen(power, req)) power.check(ctx);
        // Played after locking in: your pick comes back, and you pick again once the card is done (owner
        // 2026-12-18: locking in doesn't close your cards). So a card of yours never hangs over set heroes.
        CardGameState picks = state(leagueId);
        if (picks.lockedIn(seriesId, userId, g.number())) picks.unlock(seriesId, userId, g.number());
        boolean onThem = power.target() == GamePower.Target.OPPONENT;
        boolean onBoth = power.target() == GamePower.Target.BOTH;
        Long target = onThem ? g.opponent() : null;
        String declared = declared(power, req);
        if (onThem && guardUp(g)) {
            String summary = ctx.them() + "'s Ward stopped " + ctx.me() + "'s " + card.name() + ".";
            Long id = insert(leagueId, card.id(), userId, target, g.t().getId(), seriesId, g.number(), key, "blocked", null, null, summary, null);
            after(g, userId, target, ctx.me() + " played " + card.name(), summary);
            return new PlayResultDto(id, card.id(), "blocked", summary);
        }
        int countsFor = power.countsFor(ctx);
        // A card the other player can answer waits for their answer before it acts (owner 2026-12-18): they let
        // it go, lock in their hero, or answer it. That's every card played on them, and a card played on
        // yourself that Deny, Switcheroo or Leech can answer (owner 2026-12-19: it waits too, it doesn't act
        // first). Always, whether or not they hold a card that can answer, so nobody learns what the other
        // holds, and also when they've locked in (they can still answer). Not when they can't answer anyway:
        // no login. So does a card played on the game for both (owner 2026-12-30), which Overrule answers.
        // While it waits it's this game's card; the game it counts for (a Redo's is the one it wipes) is
        // written when it acts.
        if ((onThem || onBoth || power.answerable()) && canAnswer(g)) {
            String waiting = ctx.me() + " played " + card.name() + (onThem ? " on " + ctx.them() : "") + (declared == null ? "" : ": " + declared) + ".";
            Long id = insert(leagueId, card.id(), userId, target, g.t().getId(), seriesId, g.number(), key, "pending", null, null, waiting, null);
            jdbc.sql("update card_plays set request = :r where id = :id").param("r", write(req)).param("id", id).update();
            after(g, userId, g.opponent(), ctx.me() + " played " + card.name(), "Answer it or let it go.");
            return new PlayResultDto(id, card.id(), "pending", waiting);
        }
        // Nothing to wait for, but it asks for a choice that wasn't sent with it: it asks now, on the match page.
        if (!chosen(power, req)) {
            String asking = ctx.me() + " played " + card.name() + (onThem ? " on " + ctx.them() : "") + ".";
            Long id = insert(leagueId, card.id(), userId, target, g.t().getId(), seriesId, countsFor, key, "choosing", null, null, asking, null);
            after(g, userId, target, ctx.me() + " played " + card.name(), asking);
            return new PlayResultDto(id, card.id(), "choosing", asking);
        }
        String summary = power.apply(ctx);
        Long id = insert(leagueId, card.id(), userId, target, g.t().getId(), seriesId, countsFor, key, "applied", null, null, summary, null);
        saveEffects(id, ctx.effects());
        after(g, userId, target, ctx.me() + " played " + card.name(), summary);
        return new PlayResultDto(id, card.id(), "applied", summary);
    }

    /**
     * Answers a card waiting for your answer: one played on you (Freeze, Mirror) or one your opponent played
     * on themselves (Deny, Switcheroo, Leech). An answer that stops it: the card never acts. Leech doesn't:
     * the card goes through for them. Then the answer's power does what it does.
     */
    @Transactional
    public PlayResultDto respond(Long leagueId, Long playId, String key, Long userId) {
        Card card = card(leagueId, key);
        if (!(card.power() instanceof AnswerPower power)) throw ApiException.badRequest("VALIDATION", card.name() + " doesn't answer a card.");
        Play p = playRow(leagueId, playId);
        if (p.seriesId() == null || userId.equals(p.userId()) || !"pending".equals(p.state())) {
            throw ApiException.conflict("CANT_ANSWER", "There's nothing to answer.");
        }
        lockSeries(p.seriesId());
        if (!"pending".equals(playRow(leagueId, playId).state())) throw ApiException.conflict("CANT_ANSWER", "There's nothing to answer.");
        Game g = game(leagueId, p.seriesId(), userId);
        if (g.number() != p.game()) throw ApiException.conflict("CANT_ANSWER", "That game is over.");
        Card played = cardById(p.cardId());
        if (!(played.power() instanceof GamePower incoming) || !power.answers(incoming)) {
            throw ApiException.conflict("CANT_ANSWER", card.name() + " can't answer " + played.name() + ".");
        }
        if (answered(playId)) throw ApiException.conflict("CANT_ANSWER", "It's been answered already.");
        requireHolds(leagueId, card.id(), userId);
        // What the card declared goes to whoever answers it: bounced back, it acts as declared. Never a
        // face-down hero: that isn't pointed at until the card has landed.
        PlayRequest said = read(jdbc.sql("select coalesce(request, '|||') from card_plays where id = :id").param("id", playId).query((rs, n) -> rs.getString(1)).single());
        GameContext ctx = context(g, said == null || !incoming.declares() ? null : new PlayRequest(null, said.role(), null, said.option()));
        String why = whyNot(g, card, ctx);
        if (why == null) why = power.whyNotThis(ctx, incoming);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        if (power.undoes()) jdbc.sql("update card_plays set state = 'cancelled' where id = :id").param("id", playId).update();
        else through(leagueId, p);
        Answer answer = power.answer(ctx, new Incoming(incoming, played.name(), p.userId()));
        // It changed your own hand (Switcheroo, Leech): your pick comes back, as when you play a card after locking in.
        CardGameState picks = state(leagueId);
        boolean mine = ctx.effects().all().stream().anyMatch(e -> userId.equals(e.userId()) && e.heroId() != null);
        if (mine && picks.lockedIn(p.seriesId(), userId, g.number())) picks.unlock(p.seriesId(), userId, g.number());
        // The card it bounced back asks for a choice first: the answer waits for it, as a card you play does.
        String state = answer.asks() ? "choosing" : "applied";
        Long id = insert(leagueId, card.id(), userId, p.userId(), g.t().getId(), p.seriesId(), g.number(), answer.effect(), state, playId,
                null, answer.summary(), null);
        saveEffects(id, ctx.effects());
        after(g, userId, p.userId(), ctx.me() + " answered with " + card.name(), answer.summary());
        return new PlayResultDto(id, card.id(), state, answer.summary(), answer.asks() ? played.id() : null);
    }

    /** Lets a card waiting for your answer through without answering it: it acts now. */
    @Transactional
    public PlayResultDto letGo(Long leagueId, Long playId, Long userId) {
        Play p = playRow(leagueId, playId);
        if (p.seriesId() == null || userId.equals(p.userId()) || !"pending".equals(p.state())) {
            throw ApiException.conflict("CANT_ANSWER", "There's nothing to answer.");
        }
        game(leagueId, p.seriesId(), userId); // only the match's other player
        lockSeries(p.seriesId());
        p = playRow(leagueId, playId); // again, now nothing else can answer it
        if (!"pending".equals(p.state())) throw ApiException.conflict("CANT_ANSWER", "There's nothing to answer.");
        return through(leagueId, p);
    }

    /**
     * A player is about to lock in their hero for this game (the game module asks, holding the match): not
     * while a card of theirs waits for the other's answer; and a card waiting on them goes through first,
     * since locking in is letting it go.
     */
    @Transactional
    public void beforePick(Long leagueId, Long seriesId, Long userId) {
        List<Play> waiting = jdbc.sql("""
                select id, card_id, user_id, target_user_id, series_id, game, effect, state, snapshot, summary from card_plays
                where series_id = :s and state in ('pending', 'choosing') order by id""")
                .param("s", seriesId).query(CardPlays::play).list();
        for (Play p : waiting) {
            if (!userId.equals(p.userId())) continue;
            if ("choosing".equals(p.state())) {
                throw ApiException.conflict("CHOOSE_FIRST", "Choose for your " + acting(leagueId, p).name() + " first.");
            }
            TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow();
            Long other = userId.equals(s.getPlayer1Id()) ? s.getPlayer2Id() : s.getPlayer1Id();
            throw ApiException.conflict("WAIT_FOR_ANSWER", name(other) + " hasn't answered your " + cardById(p.cardId()).name() + " yet.");
        }
        for (Play p : waiting) if (!userId.equals(p.userId()) && "pending".equals(p.state())) through(leagueId, p);
    }

    /** A waiting card acts: from the side of whoever played it, with what they chose then. */
    private PlayResultDto through(Long leagueId, Play p) {
        Game g = game(leagueId, p.seriesId(), p.userId());
        Card card = cardById(p.cardId());
        if (!(card.power() instanceof GamePower power) || g.number() != p.game()) {
            throw ApiException.conflict("CANT_ANSWER", "That game is over.");
        }
        PlayRequest req = read(jdbc.sql("select request from card_plays where id = :id").param("id", p.id())
                .query((rs, n) -> rs.getString(1)).single());
        GameContext ctx = context(g, req);
        if (!chosen(power, req)) {
            // Through, and now it asks whoever played it (owner 2026-12-18: you choose on the match page, after).
            jdbc.sql("update card_plays set state = 'choosing' where id = :id").param("id", p.id()).update();
            after(g, g.opponent(), p.userId(), ctx.them() + " let your " + card.name() + " through", "Choose now.");
            return new PlayResultDto(p.id(), card.id(), "choosing", p.summary());
        }
        int countsFor = power.countsFor(ctx);
        String summary = power.apply(ctx);
        jdbc.sql("update card_plays set state = 'applied', summary = :sum, game = :g where id = :id")
                .param("sum", summary).param("g", countsFor).param("id", p.id()).update();
        saveEffects(p.id(), ctx.effects());
        after(g, g.opponent(), p.userId(), ctx.them() + " let your " + card.name() + " through", summary);
        return new PlayResultDto(p.id(), card.id(), "applied", summary);
    }

    /**
     * The card that acts when a play does: the card played, or the one an answer bounced back (Mirror), which
     * then acts for whoever answered.
     */
    private Card acting(Long leagueId, Play p) {
        Card played = cardById(p.cardId());
        return p.effect() == null || p.effect().equals(played.key()) ? played : card(leagueId, p.effect());
    }

    /**
     * Whoever played a card that's through chooses what it asks for (a face-down hero, a role, a spell): it
     * acts now. So does whoever bounced such a card back: it's theirs to choose for.
     */
    @Transactional
    public PlayResultDto choose(Long leagueId, Long playId, PlayRequest req, Long userId) {
        Play p = playRow(leagueId, playId);
        if (!userId.equals(p.userId()) || !"choosing".equals(p.state())) throw ApiException.conflict("CANT_CHOOSE", "There's nothing to choose.");
        lockSeries(p.seriesId());
        if (!"choosing".equals(playRow(leagueId, playId).state())) throw ApiException.conflict("CANT_CHOOSE", "There's nothing to choose.");
        Game g = game(leagueId, p.seriesId(), userId);
        Card played = cardById(p.cardId());
        Card card = acting(leagueId, p);
        if (!(card.power() instanceof GamePower power) || g.number() != p.game()) throw ApiException.conflict("CANT_CHOOSE", "That game is over.");
        if (!chosen(power, req)) throw ApiException.badRequest("VALIDATION", "Choose one.");
        GameContext ctx = context(g, req);
        // What it would act on may be gone by now (they locked in their last hero): then it's over, used.
        String gone = power.whyNot(ctx);
        if (gone != null) {
            jdbc.sql("update card_plays set state = 'cancelled', summary = :sum where id = :id").param("sum", gone).param("id", playId).update();
            after(g, userId, p.target(), ctx.me() + "'s " + card.name() + " came to nothing", gone);
            return new PlayResultDto(playId, played.id(), "cancelled", gone);
        }
        power.check(ctx);
        String summary = power.apply(ctx);
        jdbc.sql("update card_plays set state = 'applied', summary = :sum where id = :id").param("sum", summary).param("id", playId).update();
        saveEffects(playId, ctx.effects());
        after(g, userId, p.target(), ctx.me() + (card == played ? " played " : " answered with ") + played.name(), summary);
        return new PlayResultDto(playId, played.id(), "applied", summary);
    }

    /** What the card asks for was sent with it (nothing to ask: yes). */
    private static boolean chosen(GamePower power, PlayRequest req) {
        return switch (power.choose()) {
            case NOTHING -> true;
            case THEIR_HERO -> req != null && req.position() != null;
            case ROLE -> req != null && req.role() != null;
            case OPTION -> req != null && req.option() != null;
            case OWN_HERO -> req != null && req.heroId() != null;
        };
    }

    /** What a card declares, in words for the other player: the role or the option sent with it; null when it declares nothing. */
    private static String declared(GamePower power, PlayRequest req) {
        if (!power.declares() || req == null) return null;
        return power.choose() == GamePower.Choose.ROLE ? req.role() : req.option();
    }

    /** The other player can answer a card: they have a login. Locked in or not (owner 2026-12-18). */
    private boolean canAnswer(Game g) {
        return jdbc.sql("select password_hash is not null from users where id = :u").param("u", g.opponent()).query(Boolean.class).single();
    }

    private boolean waitingOn(Long seriesId, int game, Long userId) {
        return jdbc.sql("select exists (select 1 from card_plays where series_id = :s and game = :g and user_id <> :u and state = 'pending')")
                .param("s", seriesId).param("g", game).param("u", userId).query(Boolean.class).single();
    }

    /** What was chosen with a card (a face-down hero, a role, a hero, an option), kept while it waits: "position|role|hero|option". */
    private static String write(PlayRequest r) {
        if (r == null) return null;
        return (r.position() == null ? "" : r.position()) + "|" + (r.role() == null ? "" : r.role()) + "|" + (r.heroId() == null ? "" : r.heroId())
                + "|" + (r.option() == null ? "" : r.option());
    }

    private static PlayRequest read(String s) {
        if (s == null) return null;
        String[] parts = s.split("\\|", -1);
        // Three parts: a play that was waiting when options arrived.
        return new PlayRequest(parts[0].isEmpty() ? null : Integer.valueOf(parts[0]), parts[1].isEmpty() ? null : parts[1],
                parts[2].isEmpty() ? null : Long.valueOf(parts[2]), parts.length < 4 || parts[3].isEmpty() ? null : parts[3]);
    }

    /**
     * How long "choosing a card" lasts without the app renewing it (it renews every 8 seconds). Short, so it
     * doesn't linger when their app went away without closing the cards (owner 2026-12-18).
     */
    static final Duration BROWSING = Duration.ofSeconds(20);

    /**
     * You opened or closed your cards in a game: your opponent sees you're choosing a card (how many you
     * hold, never which). Opening and closing tell everyone's screens; a renewal while open doesn't.
     */
    @Transactional
    public void browsing(Long leagueId, Long seriesId, boolean open, Long userId) {
        game(leagueId, seriesId, userId);
        boolean was = browsingNow(seriesId, userId);
        if (open) {
            jdbc.sql("""
                    insert into card_browsing (series_id, user_id, until) values (:s, :u, :until)
                    on conflict (series_id, user_id) do update set until = excluded.until""")
                    .param("s", seriesId).param("u", userId).param("until", Timestamp.from(clock.instant().plus(BROWSING))).update();
        } else {
            jdbc.sql("delete from card_browsing where series_id = :s and user_id = :u").param("s", seriesId).param("u", userId).update();
        }
        if (was != open) {
            Tournament t = tournaments.findById(seriesRepo.findById(seriesId).orElseThrow().getTournamentId()).orElseThrow();
            events.record(leagueId, userId, "tournament.browsing", new TournamentChanged(t.getId(), t.getStatus()));
        }
    }

    /**
     * Cards left open by an app that went away without saying so: closed once their time is up, and every
     * screen is told, exactly as if the player had closed them. So no screen has to keep asking.
     */
    @Scheduled(fixedDelay = 5_000)
    @Transactional
    public void lapseBrowsing() {
        List<long[]> gone = jdbc.sql("delete from card_browsing where until <= :now returning series_id, user_id")
                .param("now", Timestamp.from(clock.instant())).query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).list();
        for (long[] g : gone) {
            seriesRepo.findById(g[0]).flatMap(s -> tournaments.findById(s.getTournamentId()))
                    .ifPresent(t -> events.record(t.getLeagueId(), g[1], "tournament.browsing", new TournamentChanged(t.getId(), t.getStatus())));
        }
    }

    private boolean browsingNow(Long seriesId, Long userId) {
        return jdbc.sql("select exists (select 1 from card_browsing where series_id = :s and user_id = :u and until > :now)")
                .param("s", seriesId).param("u", userId).param("now", Timestamp.from(clock.instant())).query(Boolean.class).single();
    }

    // ------------------------------------------------------------------ outside a game

    /** What a card used outside a game can be used on, and why you can't use it now (null: you can). Only yours. */
    @Transactional(readOnly = true)
    public ChoicesDto choices(Long leagueId, String key, Long userId) {
        Card card = card(leagueId, key);
        if (!(card.power() instanceof OutsidePower power)) throw notNow(card.power());
        OutsideContext ctx = new OutsideContext(leagueId, userId, name(userId));
        String why = !holds(leagueId, card.id(), userId) ? "You don't hold " + card.name() + "." : whyNot(card, power, ctx);
        List<ChoiceDto> choices = power.choices(ctx).stream()
                .map(c -> new ChoiceDto(c.id(), c.label(), c.action(), c.userId(), c.cardKey())).toList();
        return new ChoicesDto(power.prompt(), why, choices);
    }

    /** Uses a card outside a game on one of its choices (Recharge a card, Challenge a title). */
    @Transactional
    public UseResultDto use(Long leagueId, String key, Long choiceId, Long userId) {
        Card card = card(leagueId, key);
        if (!(card.power() instanceof OutsidePower power)) throw notNow(card.power());
        lockHold(leagueId, card.id(), userId); // two quick uses can't both pass its cooldown
        OutsideContext ctx = new OutsideContext(leagueId, userId, name(userId));
        String why = whyNot(card, power, ctx);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        Used used = power.use(ctx, choiceId);
        Long id = insert(leagueId, card.id(), userId, used.targetUserId(), used.tournamentId(), used.seriesId(), null, key, "applied", null,
                used.targetCardId(), used.summary(), null);
        saveEffects(id, ctx.effects());
        // Your other screens refresh; the event never says which card (nobody knows your cards).
        events.record(leagueId, userId, "card.used", new CardUsed(used.tournamentId()));
        return new UseResultDto(used.message(), used.tournamentId());
    }

    private String whyNot(Card card, OutsidePower power, OutsideContext ctx) {
        String why = power.whyNot(ctx);
        return why != null ? why : cooldownReason(ctx.leagueId(), card, ctx.userId(), null, null);
    }

    // ------------------------------------------------------------------ reading

    /** Your cards in a game: ready or why not, what you played, and a card on you to answer. Only yours. */
    @Transactional
    public SeriesCardsDto state(Long leagueId, Long seriesId, Long userId) {
        Game g = game(leagueId, seriesId, userId);
        int game = g.number();
        GameContext ctx = context(g, null);
        List<CardStateDto> mine = new ArrayList<>();
        List<Card> held = held(leagueId, userId);
        Map<Long, String> rarities = new HashMap<>();
        jdbc.sql("select card_id, rarity from card_holds where league_id = :l and user_id = :u and until is null")
                .param("l", leagueId).param("u", userId).query(rs -> {
                    rarities.put(rs.getLong(1), Rarity.ofLevel(rs.getInt(2)).id());
                });
        // Why each card can't be played now (null: it can), worked out once: the answers below ask again.
        Map<Long, String> blocked = new HashMap<>();
        for (Card c : held) {
            String no = !(c.power() instanceof OutsidePower outside) ? whyNot(g, c, ctx)
                    // A card that's used, not played on the game: from here if that's its place (Unbroken).
                    : outside.inMatch() ? whyNot(c, outside, new OutsideContext(leagueId, userId, ctx.me()))
                    : "Use it from your cards, outside a game.";
            blocked.put(c.id(), no);
            // An answer waits for a card to answer: not ready, and nothing to say about it. Its colour says it's
            // a defence (owner 2026-12-19: no "Play it when..." line in your cards).
            mine.add(new CardStateDto(c.id(), c.key(), rarities.get(c.id()), no == null && !(c.power() instanceof AnswerPower), no));
        }
        PlayResultDto myPlay = jdbc.sql("""
                select id, card_id, user_id, target_user_id, series_id, game, effect, state, snapshot, summary from card_plays
                where series_id = :s and game = :g and user_id = :u order by id desc limit 1""")
                .param("s", seriesId).param("g", game).param("u", userId).query(CardPlays::play).optional()
                .map(p -> new PlayResultDto(p.id(), p.cardId(), p.state(), p.summary(), "choosing".equals(p.state()) ? acting(leagueId, p).id() : null))
                .orElse(null);
        CardGameState fx = state(leagueId);
        IncomingDto incoming = incoming(g, held, blocked, ctx);
        List<String> roles = new ArrayList<>(engine.activeRoles(leagueId));
        roles.removeAll(g.v().roles().stream().filter(Objects::nonNull).toList());
        // Your opponent has their cards open, and the heroes aren't both in: how many they hold (never which).
        Integer choosing = browsingNow(seriesId, g.opponent()) && !(fx.lockedIn(seriesId, g.opponent(), game) && fx.lockedIn(seriesId, userId, game))
                ? held(leagueId, g.opponent()).size() : null;
        // The card they played this game (not one you undid): you see every card played, also one on themselves.
        OpponentPlayDto theirs = jdbc.sql("""
                select p.id, c.id, c.key, c.name, p.rarity, p.state, p.summary from card_plays p join cards c on c.id = p.card_id
                where p.series_id = :s and p.game = :g and p.user_id = :o and p.state in ('applied', 'blocked')
                order by p.id desc limit 1""")
                .param("s", seriesId).param("g", game).param("o", g.opponent())
                .query((rs, n) -> new OpponentPlayDto(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), Rarity.ofLevel(rs.getInt(5)).id(),
                        rs.getString(6), rs.getString(7)))
                .optional().orElse(null);
        List<GameRuleDto> rules = fx.rules(seriesId, game).stream().map(r -> new GameRuleDto(r.userId(), r.kind(), r.what())).toList();
        return new SeriesCardsDto(game, mine, myPlay, incoming, fx.unpicked(seriesId, g.opponent(), game), roles, choosing, theirs, rules);
    }


    /**
     * The card waiting for your answer this game (answer it or let it go): one played on you, or one they
     * played on themselves. With your cards that can answer it.
     */
    private IncomingDto incoming(Game g, List<Card> held, Map<Long, String> blocked, GameContext ctx) {
        Play p = jdbc.sql("""
                select id, card_id, user_id, target_user_id, series_id, game, effect, state, snapshot, summary from card_plays
                where series_id = :s and game = :g and user_id <> :u and state = 'pending'
                order by id desc limit 1""")
                .param("s", g.s().getId()).param("g", g.number()).param("u", g.me()).query(CardPlays::play).optional().orElse(null);
        if (p == null) return null;
        Card pc = cardById(p.cardId());
        if (!(pc.power() instanceof GamePower incoming)) return null;
        List<String> answerable = new ArrayList<>();
        for (Card c : held) {
            if (c.power() instanceof AnswerPower a && a.answers(incoming) && blocked.get(c.id()) == null && a.whyNotThis(ctx, incoming) == null) {
                answerable.add(c.key());
            }
        }
        PlayRequest said = read(jdbc.sql("select coalesce(request, '|||') from card_plays where id = :id").param("id", p.id()).query((rs, n) -> rs.getString(1)).single());
        String rarity = Rarity.ofLevel(jdbc.sql("select rarity from card_plays where id = :id").param("id", p.id()).query(Integer.class).single()).id();
        return new IncomingDto(p.id(), pc.id(), pc.key(), pc.name(), rarity, p.userId(), p.summary(), answerable, declared(incoming, said));
    }

    /**
     * A match being played, as anyone watching sees it: who's at it, who has their cards open and the rules
     * cards put on the game. The same for everyone: nothing here is one player's own.
     */
    @Transactional(readOnly = true)
    public WatchDto watch(Long leagueId, Long seriesId) {
        TournamentSeries s = seriesRepo.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournaments.findByIdAndLeagueId(s.getTournamentId(), leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
        if (s.getPlayer1Id() == null || s.getPlayer2Id() == null) throw ApiException.conflict("SERIES_NOT_READY", "Who plays this one isn't decided yet.");
        int game = engine.view(t.getId()).stream().filter(x -> x.series().getId().equals(seriesId)).findFirst().orElseThrow().game();
        CardGameState fx = state(leagueId);
        // Cards are open until both heroes are in: after that nobody is choosing one.
        boolean set = fx.lockedIn(seriesId, s.getPlayer1Id(), game) && fx.lockedIn(seriesId, s.getPlayer2Id(), game);
        List<Long> choosing = set ? List.of() : List.of(s.getPlayer1Id(), s.getPlayer2Id()).stream().filter(u -> browsingNow(seriesId, u)).toList();
        List<GameRuleDto> rules = fx.rules(seriesId, game).stream().map(r -> new GameRuleDto(r.userId(), r.kind(), r.what())).toList();
        return new WatchDto(seriesId, game, presence.at(seriesId), choosing, rules);
    }

    /** Every card played in a tournament (public). */
    @Transactional(readOnly = true)
    public List<CardPlayDto> feed(Long leagueId, Long tournamentId) {
        return jdbc.sql("""
                select p.id, c.key, c.name, c.kind, p.rarity, p.user_id, p.target_user_id, p.series_id, p.game, p.state, p.summary, p.played_at
                from card_plays p join cards c on c.id = p.card_id
                where p.league_id = :l and p.tournament_id = :t order by p.id desc""")
                .param("l", leagueId).param("t", tournamentId)
                .query((rs, n) -> new CardPlayDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), Rarity.ofLevel(rs.getInt(5)).id(),
                        rs.getLong(6), (Long) rs.getObject(7), (Long) rs.getObject(8), (Integer) rs.getObject(9), rs.getString(10), rs.getString(11),
                        rs.getTimestamp(12).toInstant()))
                .list();
    }

    // ------------------------------------------------------------------ rules

    /**
     * Why you can't play this card in this game now, or null when you can: the match is on, the heroes
     * aren't both in yet, it's your one card this game, then the card's own rule, then its cooldown.
     */
    private String whyNot(Game g, Card c, GameContext ctx) {
        int game = g.number();
        if (g.v().decided()) return "This match is over.";
        // A Challenge is played raw (owner 2026-12-18): the Challenge card is the only power-up in it.
        if (Bracket.CHALLENGE.equals(g.t().getFormat())) return "A Challenge is played without cards.";
        // The Climb (owner 2027-01-02): on the last step you play raw. Whoever you meet there still has their cards.
        if (Objects.equals(engine.stepOf(g.t().getId(), g.me()), Bracket.LAST_STEP)) return "No power cards on step " + Bracket.LAST_STEP + ".";
        // Cards are open until both heroes are in; then they're set and the game is on (owner 2026-12-18).
        CardGameState picks = state(g.t().getLeagueId());
        if (picks.lockedIn(g.s().getId(), g.me(), game) && picks.lockedIn(g.s().getId(), g.opponent(), game)) return "Both heroes are in.";
        if (c.power() instanceof GamePower && waitingOn(g.s().getId(), game, g.me())) return "Answer the card played on you first.";
        if (playedThisGame(g.s().getId(), game, g.me())) return "One card a game.";
        String own = switch (c.power()) {
            case GamePower p -> p.whyNot(ctx);
            case AnswerPower p -> p.whyNot(ctx);
            default -> null;
        };
        return own != null ? own : cooldownReason(g.t().getLeagueId(), c, g.me(), g.t(), g.s());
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
            case "once" -> {
                // Used up when it's played (it leaves its holder), so there's nothing to wait out.
                return null;
            }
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
                + " and state in ('applied', 'blocked', 'cancelled', 'pending', 'choosing') and played_at > :since and " + scope + ")")
                .param("l", leagueId).param("u", userId).param("c", c.id()).param("since", Timestamp.from(since)).param("v", value)
                .query(Boolean.class).single();
        return used ? why : null;
    }

    /**
     * The opponent has a guard up this game (a Ward) that no card of yours has met yet: a card of theirs
     * this game whose power guards, with no card of yours blocked after it.
     */
    private boolean guardUp(Game g) {
        List<Long> cards = jdbc.sql("""
                select w.card_id from card_plays w where w.series_id = :s and w.game = :g and w.user_id = :o and w.state = 'applied'
                  and not exists (select 1 from card_plays b where b.series_id = :s and b.game = :g and b.user_id = :me
                                  and b.state = 'blocked' and b.id > w.id)""")
                .param("s", g.s().getId()).param("g", g.number()).param("o", g.opponent()).param("me", g.me()).query(Long.class).list();
        return cards.stream().anyMatch(id -> cardById(id).power() instanceof GamePower p && p.guards());
    }

    private boolean playedThisGame(Long seriesId, int game, Long userId) {
        return jdbc.sql("select exists (select 1 from card_plays where series_id = :s and game = :g and user_id = :u and state in ('applied', 'blocked', 'pending', 'choosing'))")
                .param("s", seriesId).param("g", game).param("u", userId).query(Boolean.class).single();
    }

    private boolean answered(Long playId) {
        return jdbc.sql("select exists (select 1 from card_plays where response_to = :p)").param("p", playId).query(Boolean.class).single();
    }

    /** The card isn't played this way: say when it is. */
    private static ApiException notNow(CardPower power) {
        return switch (power.timing()) {
            case OUTSIDE -> ApiException.conflict("NOT_IN_A_GAME", "This one isn't played in a game.");
            case ANSWER -> ApiException.conflict("ANSWER_ONLY", "Play it when a card lands on you.");
            case GAME -> ApiException.conflict("IN_A_GAME_ONLY", "Play it in a game, before you pick your hero.");
        };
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

    private GameContext context(Game g, PlayRequest req) {
        return new GameContext(g.t().getLeagueId(), g.t(), g.s(), g.v(), g.me(), g.opponent(), name(g.me()), name(g.opponent()),
                req == null ? null : req.position(), req == null ? null : req.role(), req == null ? null : req.heroId(),
                req == null ? null : req.option(), new Effects());
    }

    private void lockSeries(Long seriesId) {
        jdbc.sql("select id from tournament_series where id = :s for update").param("s", seriesId).query(Long.class).optional()
                .orElseThrow(() -> ApiException.notFound("Tournament match"));
    }

    /** Your hold of the card, row-locked: you hold it, and uses of it run one at a time. */
    private void lockHold(Long leagueId, Long cardId, Long userId) {
        jdbc.sql("select id from card_holds where league_id = :l and card_id = :c and user_id = :u and until is null for update")
                .param("l", leagueId).param("c", cardId).param("u", userId).query(Long.class).optional()
                .orElseThrow(() -> ApiException.conflict("NOT_YOUR_CARD", "You don't hold that card any more."));
    }

    /** Payload of card.used: where it was played, if anywhere; never which card. */
    record CardUsed(Long tournamentId) {
    }

    private Card card(Long leagueId, String key) {
        return jdbc.sql("""
                select c.id, c.key, c.name, c.cooldown, c.game_id from cards c join leagues l on l.game_id = c.game_id
                where l.id = :l and c.key = :k""")
                .param("l", leagueId).param("k", key).query(this::card).optional()
                .orElseThrow(() -> ApiException.notFound("Card"));
    }

    private Card cardById(Long id) {
        return jdbc.sql("select id, key, name, cooldown, game_id from cards where id = :c").param("c", id).query(this::card).single();
    }

    private List<Card> held(Long leagueId, Long userId) {
        return jdbc.sql("""
                select c.id, c.key, c.name, c.cooldown, c.game_id from card_holds h join cards c on c.id = h.card_id
                where h.league_id = :l and h.user_id = :u and h.until is null order by c.id""")
                .param("l", leagueId).param("u", userId).query(this::card).list();
    }

    private Card card(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Card(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), powers.of(rs.getString(5), rs.getString(2)));
    }

    private boolean holds(Long leagueId, Long cardId, Long userId) {
        return jdbc.sql("select exists (select 1 from card_holds where league_id = :l and card_id = :c and user_id = :u and until is null)")
                .param("l", leagueId).param("c", cardId).param("u", userId).query(Boolean.class).single();
    }

    private void requireHolds(Long leagueId, Long cardId, Long userId) {
        if (!holds(leagueId, cardId, userId)) throw ApiException.conflict("NOT_YOUR_CARD", "You don't hold that card any more.");
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }

    private CardGameState state(Long leagueId) {
        String gameId = jdbc.sql("select game_id from leagues where id = :l").param("l", leagueId).query(String.class).single();
        return states.stream().filter(m -> m.gameId().equals(gameId)).findFirst()
                .orElseThrow(() -> ApiException.conflict("NO_CARDS", "Cards aren't played in this game."));
    }

    /** The play, with the rarity of the copy it was played from: the one they hold, or held until this play used it up. */
    private Long insert(Long leagueId, Long cardId, Long userId, Long target, Long tournamentId, Long seriesId, Integer game, String effect,
            String state, Long responseTo, Long targetCard, String summary, String snapshot) {
        return jdbc.sql("""
                insert into card_plays (league_id, card_id, user_id, target_user_id, tournament_id, series_id, game, effect, state,
                    response_to, target_card_id, summary, snapshot, played_at, rarity)
                values (:l, :c, :u, :tu, :t, :s, :g, :e, :st, :r, :tc, :sum, :snap, :at, coalesce((
                    select h.rarity from card_holds h where h.league_id = :l and h.card_id = :c and h.user_id = :u
                    order by h.until is not null, h.since desc, h.id desc limit 1), 2)) returning id""")
                .param("l", leagueId).param("c", cardId).param("u", userId).param("tu", target).param("t", tournamentId)
                .param("s", seriesId).param("g", game).param("e", effect).param("st", state).param("r", responseTo)
                .param("tc", targetCard).param("sum", summary).param("snap", snapshot).param("at", Timestamp.from(clock.instant()))
                .query(Long.class).single();
    }

    /** What the play changed, as its power wrote it down (card_effects). */
    private void saveEffects(Long playId, Effects effects) {
        for (Effect e : effects.all()) {
            jdbc.sql("""
                    insert into card_effects (play_id, kind, user_id, hero_id, role, match_id, card_id, amount, detail)
                    values (:p, :k, :u, :h, :r, :m, :c, :a, :d)""")
                    .param("p", playId).param("k", e.kind().value()).param("u", e.userId()).param("h", e.heroId()).param("r", e.role())
                    .param("m", e.matchId()).param("c", e.cardId()).param("a", e.amount()).param("d", e.detail()).update();
        }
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
