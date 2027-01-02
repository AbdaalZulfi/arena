package com.abdaalrana.arena.games.mlbb.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.cards.CardPlays;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.cards.HandRule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.FaceOffHeroesDto;
import com.abdaalrana.arena.notifications.Notifier;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.HandDto;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.SeriesPicksDto;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroDtos.TakenHeroDto;
import com.abdaalrana.arena.tournaments.Tournament;
import com.abdaalrana.arena.tournaments.TournamentDtos.TournamentChanged;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentEngine.SeriesView;
import com.abdaalrana.arena.tournaments.TournamentRepository;
import com.abdaalrana.arena.tournaments.TournamentSeries;
import com.abdaalrana.arena.tournaments.TournamentSeriesRepository;

/**
 * Heroes in an MLBB tournament (PLAN.md milestone 15, slice 2b): the admin's bans, each player's
 * private hand for a match (three heroes; in The Climb as many as their step allows), the blind pick (user decision 2026-12-14: everyone sees who has
 * picked, never what), Face-off's reveal once both have, and the check on saved matches.
 */
@Service
public class TournamentHeroes {

    /** Three heroes to pick from, private to the player (user decision 2026-12-14). */
    public static final int HAND_SIZE = 3;
    /** The Climb (owner 2027-01-02): the higher you stand, the fewer heroes. From the ground to step 4. */
    private static final int[] HAND_BY_STEP = {4, 3, 2, 1, 1};

    private final MlbbModule module;
    private final TournamentRepository tournaments;
    private final TournamentSeriesRepository series;
    private final CharacterRepository characters;
    private final EventLog events;
    private final JdbcClient jdbc;
    private final RandomGenerator random;
    private final Clock clock;
    private final Notifier notifier;
    private final TournamentEngine engine;
    /** Asked before a hero is locked in (a card may be waiting for an answer); lazy, since the cards know the hands. */
    private final CardPlays cards;
    private final Horses horses;
    private final java.util.Map<String, HandRule> handRules = new java.util.HashMap<>();

    public TournamentHeroes(MlbbModule module, TournamentRepository tournaments, TournamentSeriesRepository series,
            CharacterRepository characters, EventLog events, JdbcClient jdbc, RandomGenerator random, Clock clock, Notifier notifier,
            TournamentEngine engine, List<HandRule> handRules, @Lazy CardPlays cards, Horses horses) {
        this.horses = horses;
        this.cards = cards;
        for (HandRule r : handRules) this.handRules.put(r.key(), r);
        this.notifier = notifier;
        this.engine = engine;
        this.module = module;
        this.tournaments = tournaments;
        this.series = series;
        this.characters = characters;
        this.events = events;
        this.jdbc = jdbc;
        this.random = random;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ bans

    @Transactional(readOnly = true)
    public List<Long> bans(Long leagueId, Long tournamentId) {
        module.requireLeague(leagueId);
        tournament(leagueId, tournamentId);
        return banned(tournamentId);
    }

    /** Replaces the bans; only while the tournament hasn't started. The game's own bans always stay on. */
    @Transactional
    public List<Long> setBans(Long leagueId, Long tournamentId, List<Long> heroIds, AuthUser admin) {
        module.requireLeague(leagueId);
        Tournament t = tournaments.lock(tournamentId, leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
        if (!Tournament.ANNOUNCED.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_STARTED", "Bans can only change before the tournament starts.");
        }
        Set<Long> ids = new LinkedHashSet<>(module.standingBans());
        if (heroIds != null) ids.addAll(heroIds);
        for (Long id : ids) {
            characters.findById(id).filter(c -> MlbbModule.GAME_ID.equals(c.getGameId()))
                    .orElseThrow(() -> ApiException.notFound("Hero"));
        }
        jdbc.sql("delete from mlbb_tournament_bans where tournament_id = :t").param("t", tournamentId).update();
        for (Long id : ids) {
            jdbc.sql("insert into mlbb_tournament_bans (tournament_id, character_id) values (:t, :c)")
                    .param("t", tournamentId).param("c", id).update();
        }
        events.record(leagueId, admin.id(), "tournament.updated", new TournamentChanged(tournamentId, t.getStatus()));
        return banned(tournamentId);
    }

    // ------------------------------------------------------------------ hands

    /**
     * A player's private hand for a series (dealt on first look), their pick, and whether the other side
     * has picked. Only that player sees it; the admin too, but only for a player without a login (they
     * can't sign in to pick, PLAN.md 5.1).
     */
    @Transactional
    public HandDto hand(Long leagueId, Long seriesId, Long playerId, AuthUser user) {
        TournamentSeries s = playableSeries(leagueId, seriesId);
        Long player = playerId == null ? user.id() : playerId;
        requireHandOwner(s, player, user, false);
        Long opponent = player.equals(s.getPlayer1Id()) ? s.getPlayer2Id() : s.getPlayer1Id();
        SeriesView v = now(s);
        int game = v.game();
        List<Long> mine = ensureHand(s, player, game, v.currentRole());
        // The Joust: a Charge is called before you see your heroes, so from here it's too late.
        if (player.equals(user.id()) && !v.decided()) engine.looked(s, player);
        Long opponentPick = pick(seriesId, opponent, game);
        // Power cards that keep acting on this game (PLAN.md 3.9): what they let the player see.
        HandRule.HandView view = handView(s, player, opponent, game, v.currentRole(), opponentPick);
        for (HandRule r : rulesInPlay(seriesId, game, player)) r.reveal(view);
        // What a card took out of this hand this game, as the card wrote it down; not one that's back in it.
        List<TakenHeroDto> taken = jdbc.sql("""
                select e.hero_id, p.effect from card_effects e join card_plays p on p.id = e.play_id
                where p.series_id = :s and p.game = :g and p.state = 'applied' and e.kind = 'hero_taken' and e.user_id = :u
                  and e.hero_id is not null
                order by e.id""")
                .param("s", seriesId).param("g", game).param("u", player)
                .query((rs, n) -> new TakenHeroDto(rs.getLong(1), rs.getString(2))).list().stream()
                .filter(t -> !mine.contains(t.heroId())).toList();
        List<Long> copied = jdbc.sql("""
                select distinct e.hero_id from card_effects e join card_plays p on p.id = e.play_id
                where p.series_id = :s and p.game = :g and p.state = 'applied' and e.kind = 'hero_copied' and e.user_id = :u
                  and e.hero_id is not null""")
                .param("s", seriesId).param("g", game).param("u", player)
                .query(Long.class).list().stream().filter(mine::contains).toList();
        return new HandDto(seriesId, player, mine, pick(seriesId, player, game), opponentPick != null, game, v.currentRole(),
                view.opponentHeroIds(), view.shownPick(), view.waiting(), taken, copied,
                horses.in(seriesId, player).filter(mine::contains).orElse(null));
    }

    /**
     * Picks a hero of the hand. It can change until both players have picked; then the heroes are set.
     * heroId null: Arena picks one of the hand at random, for a player without a login, by the admin.
     * That's how the admin's own opponent gets a hero without the admin ever seeing their hand.
     */
    @Transactional
    public HandDto lock(Long leagueId, Long seriesId, Long playerId, Long heroId, AuthUser user) {
        TournamentSeries s = playableSeries(leagueId, seriesId);
        Long player = playerId == null ? user.id() : playerId;
        boolean blind = heroId == null;
        if (blind && player.equals(user.id())) throw ApiException.badRequest("PICK_A_HERO", "Pick one of your heroes.");
        requireHandOwner(s, player, user, blind);
        SeriesView v = now(s);
        if (v.decided()) throw ApiException.conflict("SERIES_DECIDED", "This one is already decided.");
        int game = v.game();
        if (blind) {
            List<Long> hand = ensureHand(s, player, game, v.currentRole());
            heroId = hand.get(random.nextInt(hand.size()));
        }
        jdbc.sql("select id from tournament_series where id = :s for update").param("s", seriesId).query(Long.class).single();
        if (pick(seriesId, s.getPlayer1Id(), game) != null && pick(seriesId, s.getPlayer2Id(), game) != null) {
            throw ApiException.conflict("PICKS_SET", "Both heroes are in: they're set for this game.");
        }
        cards.beforePick(leagueId, seriesId, player);
        Long opponent = player.equals(s.getPlayer1Id()) ? s.getPlayer2Id() : s.getPlayer1Id();
        HandRule.HandView view = handView(s, player, opponent, game, v.currentRole(), pick(seriesId, opponent, game));
        for (HandRule r : rulesInPlay(seriesId, game, player)) {
            String wait = r.whyWait(view);
            if (wait != null) throw ApiException.conflict("WAIT_FOR_OPPONENT", wait);
        }
        if (!ensureHand(s, player, game, v.currentRole()).contains(heroId)) {
            throw ApiException.badRequest("NOT_IN_HAND", "That hero isn't in your hand.");
        }
        if (horses.in(seriesId, player).filter(heroId::equals).isPresent() && horses.riddenElsewhere(s.getTournamentId(), seriesId, player, heroId)) {
            throw ApiException.conflict("HORSE_TAKEN", "You can play the hero you took in one game only. You've picked it in the other one.");
        }
        boolean firstPick = pick(seriesId, player, game) == null;
        jdbc.sql("""
                insert into mlbb_hand_picks (series_id, user_id, game, character_id, locked_at) values (:s, :u, :g, :c, :at)
                on conflict (series_id, user_id, game) do update set character_id = excluded.character_id, locked_at = excluded.locked_at""")
                .param("s", seriesId).param("u", player).param("g", game).param("c", heroId).param("at", Timestamp.from(clock.instant()))
                .update();
        // Everyone's rows refresh to "picked"; the event never says which hero.
        Tournament t = tournament(leagueId, s.getTournamentId());
        events.record(leagueId, user.id(), "tournament.picked", new TournamentChanged(t.getId(), t.getStatus()));
        // The other player hears about a first pick (never which hero); a changed pick says nothing new.
        if (firstPick) {
            String path = "/tournaments/" + t.getId();
            if (pick(seriesId, opponent, game) != null) {
                notifier.toUsers(List.of(opponent), "Heroes are in", nameOf(player) + " vs " + nameOf(opponent) + ". Go play it.", path);
            } else {
                notifier.toUsers(List.of(opponent), nameOf(player) + " has picked", "Your turn. Pick your hero.", path);
            }
        }
        if (blind) {
            // Never the hand or the pick back: the admin may be this player's opponent.
            return new HandDto(seriesId, player, List.of(), null, pick(seriesId, opponent, game) != null, game, v.currentRole(), List.of(), null, false, List.of(), List.of(), null);
        }
        return hand(leagueId, seriesId, player, user);
    }

    /** Who has picked in each of a tournament's series (public): booleans only, never a hero. */
    @Transactional(readOnly = true)
    public List<SeriesPicksDto> picks(Long leagueId, Long tournamentId) {
        module.requireLeague(leagueId);
        tournament(leagueId, tournamentId);
        // Who has picked for each series' current game.
        Set<String> picked = new HashSet<>(jdbc.sql("""
                select hp.series_id || ':' || hp.user_id || ':' || hp.game from mlbb_hand_picks hp
                join tournament_series ts on ts.id = hp.series_id where ts.tournament_id = :t""")
                .param("t", tournamentId).query(String.class).list());
        List<SeriesPicksDto> out = new ArrayList<>();
        for (SeriesView v : engine.view(tournamentId).stream().sorted(java.util.Comparator.comparing(x -> x.series().getId())).toList()) {
            TournamentSeries s = v.series();
            out.add(new SeriesPicksDto(s.getId(), picked.contains(s.getId() + ":" + s.getPlayer1Id() + ":" + v.game()),
                    picked.contains(s.getId() + ":" + s.getPlayer2Id() + ":" + v.game())));
        }
        return out;
    }

    /**
     * Face-off for a series: who has picked, and both heroes only once both players have. Never a
     * hand: nobody sees what another player was dealt (fixed 2026-12-14).
     */
    @Transactional(readOnly = true)
    public FaceOffHeroesDto faceOff(Long leagueId, Long seriesId) {
        TournamentSeries s = playableSeries(leagueId, seriesId);
        Long p1 = s.getPlayer1Id();
        Long p2 = s.getPlayer2Id();
        int game = now(s).game();
        Long pick1 = pick(seriesId, p1, game);
        Long pick2 = pick(seriesId, p2, game);
        boolean reveal = pick1 != null && pick2 != null;
        return new FaceOffHeroesDto(seriesId, game, p1, pick1 != null, p2, pick2 != null, reveal ? pick1 : null, reveal ? pick2 : null);
    }

    /** Before a tournament match is saved or its heroes fixed: both have picked, and each side plays their pick. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void requireHeroes(Long seriesId, Long player1Id, Long hero1, Long player2Id, Long hero2) {
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Set<Long> banned = new HashSet<>(banned(s.getTournamentId()));
        if (banned.contains(hero1) || banned.contains(hero2)) {
            throw ApiException.badRequest("HERO_BANNED", "A banned hero can't be played in this tournament.");
        }
        int game = now(s).game();
        Long pick1 = pick(seriesId, player1Id, game);
        Long pick2 = pick(seriesId, player2Id, game);
        if (pick1 == null || pick2 == null) {
            throw ApiException.conflict("HEROES_NOT_PICKED", "Both players pick a hero from their hand first.");
        }
        if (!pick1.equals(hero1) || !pick2.equals(hero2)) {
            throw ApiException.badRequest("NOT_THE_PICKED_HERO", "Each player plays the hero they picked.");
        }
    }

    // ------------------------------------------------------------------ power cards (PLAN.md 3.9)

    /** A tournament game for a card: the series, its game and role, both hands dealt. */
    public record CardGame(TournamentSeries series, SeriesView view, int game, String role) {
    }

    public CardGame cardGame(Long seriesId) {
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        SeriesView v = now(s);
        ensureHand(s, s.getPlayer1Id(), v.game(), v.currentRole());
        ensureHand(s, s.getPlayer2Id(), v.game(), v.currentRole());
        return new CardGame(s, v, v.game(), v.currentRole());
    }

    public List<Long> handFor(Long seriesId, Long userId, int game) {
        return handOf(seriesId, userId, game);
    }

    public Long pickFor(Long seriesId, Long userId, int game) {
        return pick(seriesId, userId, game);
    }

    /** Replaces a player's hand for a game, in this order. */
    public void setHand(Long seriesId, Long userId, int game, List<Long> heroes) {
        jdbc.sql("delete from mlbb_hands where series_id = :s and user_id = :u and game = :g")
                .param("s", seriesId).param("u", userId).param("g", game).update();
        for (int i = 0; i < heroes.size(); i++) {
            jdbc.sql("insert into mlbb_hands (series_id, user_id, game, position, character_id) values (:s, :u, :g, :p, :c)")
                    .param("s", seriesId).param("u", userId).param("g", game).param("p", i + 1).param("c", heroes.get(i)).update();
        }
    }

    public void clearPick(Long seriesId, Long userId, int game) {
        jdbc.sql("delete from mlbb_hand_picks where series_id = :s and user_id = :u and game = :g")
                .param("s", seriesId).param("u", userId).param("g", game).update();
    }

    /** Both hands and picks of a game and the games after it, to be dealt again. */
    public void clearFrom(Long seriesId, int game) {
        jdbc.sql("delete from mlbb_hands where series_id = :s and game >= :g").param("s", seriesId).param("g", game).update();
        jdbc.sql("delete from mlbb_hand_picks where series_id = :s and game >= :g").param("s", seriesId).param("g", game).update();
    }

    /** Those of the heroes whose role (first or second) is this one; none when the game has no role. */
    public List<Long> ofRole(Collection<Long> heroIds, String role) {
        if (role == null || heroIds.isEmpty()) return List.of();
        return characters.findAllById(heroIds).stream()
                .filter(c -> role.equalsIgnoreCase(c.getPrimaryRole()) || role.equalsIgnoreCase(c.getSecondaryRole()))
                .map(CharacterEntity::getId).toList();
    }

    /** The heroes a player played in this tournament, the latest first. */
    public List<Long> playedInTournament(Long tournamentId, Long userId) {
        return jdbc.sql("""
                select case when m.player1_id = :u then m.character1_id else m.character2_id end
                from tournament_series_matches sm join tournament_series ts on ts.id = sm.series_id
                join matches m on m.id = sm.match_id
                where ts.tournament_id = :t and m.deleted_at is null and (m.player1_id = :u or m.player2_id = :u)
                order by m.created_at desc, m.id desc""")
                .param("u", userId).param("t", tournamentId).query(Long.class).list();
    }

    String heroName(Long heroId) {
        return characters.findById(heroId).map(CharacterEntity::getName).orElse("a hero");
    }

    /** The cards the player has in effect this game (played, not undone) that keep acting on the hands. */
    private List<HandRule> rulesInPlay(Long seriesId, int game, Long userId) {
        return jdbc.sql("""
                select effect from card_plays where series_id = :s and game = :g and user_id = :u and state = 'applied' and effect is not null
                order by id""")
                .param("s", seriesId).param("g", game).param("u", userId).query(String.class).list()
                .stream().map(handRules::get).filter(java.util.Objects::nonNull).toList();
    }

    private HandRule.HandView handView(TournamentSeries s, Long player, Long opponent, int game, String role, Long opponentPick) {
        return new HandRule.HandView(() -> ensureHand(s, opponent, game, role), opponentPick);
    }

    // ------------------------------------------------------------------ helpers

    private Tournament tournament(Long leagueId, Long tournamentId) {
        return tournaments.findByIdAndLeagueId(tournamentId, leagueId).orElseThrow(() -> ApiException.notFound("Tournament"));
    }

    private TournamentSeries playableSeries(Long leagueId, Long seriesId) {
        module.requireLeague(leagueId);
        TournamentSeries s = series.findById(seriesId).orElseThrow(() -> ApiException.notFound("Tournament match"));
        Tournament t = tournament(leagueId, s.getTournamentId());
        if (!Tournament.LIVE.equals(t.getStatus()) && !Tournament.FINISHED.equals(t.getStatus())) {
            throw ApiException.conflict("TOURNAMENT_NOT_LIVE", "This tournament isn't being played right now.");
        }
        if (s.getPlayer1Id() == null || s.getPlayer2Id() == null) {
            throw ApiException.conflict("SERIES_NOT_READY", "Who plays this one isn't decided yet.");
        }
        return s;
    }

    private List<Long> banned(Long tournamentId) {
        return jdbc.sql("select character_id from mlbb_tournament_bans where tournament_id = :t order by character_id")
                .param("t", tournamentId).query(Long.class).list();
    }

    /**
     * Only that player sees their hand. The admin may act for a player without a login, but sees their
     * hand only in a match the admin doesn't play: against them, it's a blind pick (Arena picks).
     */
    private void requireHandOwner(TournamentSeries s, Long player, AuthUser user, boolean blind) {
        if (!player.equals(s.getPlayer1Id()) && !player.equals(s.getPlayer2Id())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_MATCH", "Only its two players have hands for this match.");
        }
        if (player.equals(user.id())) return;
        boolean hasLogin = jdbc.sql("select username is not null from users where id = :u").param("u", player).query(Boolean.class).single();
        if (!user.isAdmin() || hasLogin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_HAND", "Only that player sees their hand.");
        }
        boolean opponent = user.id().equals(s.getPlayer1Id()) || user.id().equals(s.getPlayer2Id());
        if (opponent && !blind) {
            throw new ApiException(HttpStatus.FORBIDDEN, "OPPONENT_HAND", "You play them, so Arena picks for them.");
        }
    }

    private String nameOf(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }

    /** The series as its matches say now: which game is being played and its role. */
    private SeriesView now(TournamentSeries s) {
        return engine.view(s.getTournamentId()).stream().filter(v -> v.series().getId().equals(s.getId())).findFirst().orElseThrow();
    }

    private Long pick(Long seriesId, Long userId, int game) {
        return jdbc.sql("select character_id from mlbb_hand_picks where series_id = :s and user_id = :u and game = :g")
                .param("s", seriesId).param("u", userId).param("g", game).query(Long.class).optional().orElse(null);
    }

    private List<Long> handOf(Long seriesId, Long userId, int game) {
        return jdbc.sql("select character_id from mlbb_hands where series_id = :s and user_id = :u and game = :g order by position")
                .param("s", seriesId).param("u", userId).param("g", game).query(Long.class).list();
    }

    /** The player's hand for a game, dealt now if it hasn't been (the series row is locked so two looks deal once). */
    private List<Long> ensureHand(TournamentSeries s, Long userId, int game, String role) {
        List<Long> hand = handOf(s.getId(), userId, game);
        if (!hand.isEmpty()) return hand;
        jdbc.sql("select id from tournament_series where id = :s for update").param("s", s.getId()).query(Long.class).single();
        hand = handOf(s.getId(), userId, game);
        if (!hand.isEmpty()) return hand;
        // The Joust: the hero of the one they beat in a charged game comes on top, in their next game only.
        Long horse = horses.due(s.getTournamentId(), userId).orElse(null);
        List<Long> dealt = new ArrayList<>(deal(s, userId, game, role, handSize(s.getTournamentId(), userId), horse == null ? Set.of() : Set.of(horse)));
        if (dealt.isEmpty()) throw ApiException.conflict("NO_HEROES", "There are no heroes left to deal.");
        if (underdog(s, userId, game)) dealt.addAll(deal(s, userId, game, role, 1, dealt));
        if (horse != null) {
            dealt.add(horse);
            horses.mark(s.getId(), userId, horse);
        }
        for (int i = 0; i < dealt.size(); i++) {
            jdbc.sql("insert into mlbb_hands (series_id, user_id, game, position, character_id) values (:s, :u, :g, :p, :c)")
                    .param("s", s.getId()).param("u", userId).param("g", game).param("p", i + 1).param("c", dealt.get(i)).update();
        }
        return dealt;
    }

    /** Underdog, played in an earlier game of this match: a fourth hero in every game its player starts behind. */
    private boolean underdog(TournamentSeries s, Long userId, int game) {
        boolean played = jdbc.sql("""
                select exists (select 1 from card_plays p join cards c on c.id = p.card_id
                               where p.series_id = :s and p.user_id = :u and c.key = 'underdog' and p.state = 'applied' and p.game < :g)""")
                .param("s", s.getId()).param("u", userId).param("g", game).query(Boolean.class).single();
        if (!played) return false;
        SeriesView v = now(s);
        boolean first = userId.equals(s.getPlayer1Id());
        return (first ? v.wins1() : v.wins2()) < (first ? v.wins2() : v.wins1());
    }

    /**
     * How many heroes a player picks from: three, or in The Climb as many as the step they stand on allows.
     * Asked with the series row locked, so a hand is never dealt for a step they have just left.
     */
    public int handSize(Long tournamentId, Long userId) {
        Integer step = engine.stepOf(tournamentId, userId);
        return step == null ? HAND_SIZE : HAND_BY_STEP[Math.min(step, HAND_BY_STEP.length - 1)];
    }

    /**
     * A hand of heroes of the game's role that this player hasn't played in the tournament (earlier games of
     * this series included) or picked for another game, never a banned one.
     */
    private List<Long> deal(TournamentSeries s, Long userId, int game, String role) {
        return deal(s, userId, game, role, handSize(s.getTournamentId(), userId), Set.of());
    }

    /** count heroes for a hand, as deal does, never one in exclude. */
    public List<Long> deal(TournamentSeries s, Long userId, int game, String role, int count, Collection<Long> exclude) {
        return deal(s, userId, game, role, count, exclude, Set.of());
    }

    /** As deal, taking first from prefer where those are heroes the hand could hold (of the role, not banned); the rest as usual. */
    public List<Long> deal(TournamentSeries s, Long userId, int game, String role, int count, Collection<Long> exclude, Collection<Long> prefer) {
        Set<Long> banned = new HashSet<>(banned(s.getTournamentId()));
        Set<Long> used = new HashSet<>(jdbc.sql("""
                select case when m.player1_id = :u then m.character1_id else m.character2_id end
                from tournament_series_matches sm
                join tournament_series ts on ts.id = sm.series_id
                join matches m on m.id = sm.match_id
                where ts.tournament_id = :t and m.deleted_at is null
                  and (m.player1_id = :u or m.player2_id = :u)
                union
                select hp.character_id from mlbb_hand_picks hp join tournament_series ts on ts.id = hp.series_id
                where ts.tournament_id = :t and hp.user_id = :u and not (hp.series_id = :s and hp.game = :g)""")
                .param("u", userId).param("t", s.getTournamentId()).param("s", s.getId()).param("g", game)
                .query(Long.class).list());
        List<CharacterEntity> all = characters.findByGameIdOrderByNameAsc(MlbbModule.GAME_ID).stream()
                .filter(CharacterEntity::isActive).filter(c -> !banned.contains(c.getId())).toList();
        List<Long> inRole = all.stream().filter(c -> role == null || role.equalsIgnoreCase(c.getPrimaryRole())
                || role.equalsIgnoreCase(c.getSecondaryRole())).map(CharacterEntity::getId).toList();
        List<Long> out = new ArrayList<>();
        take(out, inRole.stream().filter(id -> prefer.contains(id) && !used.contains(id) && !exclude.contains(id)).toList(), count);
        take(out, inRole.stream().filter(id -> !used.contains(id) && !exclude.contains(id)).toList(), count);
        take(out, inRole.stream().filter(id -> !exclude.contains(id)).toList(), count);
        take(out, all.stream().map(CharacterEntity::getId).filter(id -> !exclude.contains(id)).toList(), count);
        return out;
    }

    /** Adds random heroes from candidates (not already in) until the hand is full. */
    private void take(List<Long> hand, List<Long> candidates, int size) {
        List<Long> left = new ArrayList<>(candidates.stream().filter(id -> !hand.contains(id)).toList());
        for (int i = left.size() - 1; i > 0; i--) Collections.swap(left, i, random.nextInt(i + 1));
        for (Long id : left) {
            if (hand.size() >= size) return;
            hand.add(id);
        }
    }
}
