package com.abdaalrana.arena.games.mlbb.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.random.RandomGenerator;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.CardEffects;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.matches.MatchDtos.MatchRemoved;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentPlay;
import com.abdaalrana.arena.tournaments.TournamentSeries;

/**
 * What each power card does to an MLBB tournament game (PLAN.md 3.9; user decisions 2026-12-17): hands of
 * heroes, picks and the game's role. Blind cards (Steal, Copycat, Sabotage) take from the heroes the
 * opponent hasn't picked; cards that replace hands or the role (Swap, Call the role, Veto) clear both
 * picks, so both pick again. The lines it returns never name a hero a blind card touched.
 */
@Component
public class MlbbCardEffects implements CardEffects {

    private final TournamentHeroes heroes;
    private final TournamentEngine engine;
    private final TournamentPlay play;
    private final JdbcClient jdbc;
    private final RandomGenerator random;
    private final Clock clock;
    private final EventLog events;

    public MlbbCardEffects(TournamentHeroes heroes, TournamentEngine engine, TournamentPlay play, JdbcClient jdbc, RandomGenerator random,
            Clock clock, EventLog events) {
        this.heroes = heroes;
        this.engine = engine;
        this.play = play;
        this.jdbc = jdbc;
        this.random = random;
        this.clock = clock;
        this.events = events;
    }

    @Override
    public String gameId() {
        return MlbbModule.GAME_ID;
    }

    @Override
    public boolean lockedIn(Long seriesId, Long userId, int game) {
        return heroes.pickFor(seriesId, userId, game) != null;
    }

    @Override
    public int unpicked(Long seriesId, Long userId, int game) {
        heroes.cardGame(seriesId);
        return unpickedOf(seriesId, userId, game).size();
    }

    // ------------------------------------------------------------------ undo (Freeze, Mirror)

    /** "role|user:hero,user:hero|user:hero": the role, the hands in order and the picks. */
    @Override
    public String snapshot(Long seriesId, int game) {
        CardGame g = heroes.cardGame(seriesId);
        StringBuilder hands = new StringBuilder();
        StringBuilder picks = new StringBuilder();
        for (Long u : List.of(g.series().getPlayer1Id(), g.series().getPlayer2Id())) {
            for (Long h : heroes.handFor(seriesId, u, game)) hands.append(hands.isEmpty() ? "" : ",").append(u).append(':').append(h);
            Long p = heroes.pickFor(seriesId, u, game);
            if (p != null) picks.append(picks.isEmpty() ? "" : ",").append(u).append(':').append(p);
        }
        return (g.role() == null ? "" : g.role()) + "|" + hands + "|" + picks;
    }

    @Override
    public void restore(Long seriesId, int game, String snapshot) {
        if (snapshot == null) return;
        String[] parts = snapshot.split("\\|", -1);
        if (!parts[0].isEmpty()) engine.setRole(seriesId, game, parts[0]);
        TournamentSeries s = heroes.cardGame(seriesId).series();
        for (Long u : List.of(s.getPlayer1Id(), s.getPlayer2Id())) {
            List<Long> hand = new ArrayList<>();
            for (String e : parts[1].split(",")) {
                if (e.isEmpty()) continue;
                String[] up = e.split(":");
                if (Long.valueOf(up[0]).equals(u)) hand.add(Long.valueOf(up[1]));
            }
            heroes.setHand(seriesId, u, game, hand);
            heroes.clearPick(seriesId, u, game);
        }
        for (String e : parts[2].split(",")) {
            if (e.isEmpty()) continue;
            String[] up = e.split(":");
            jdbc.sql("insert into mlbb_hand_picks (series_id, user_id, game, character_id, locked_at) values (:s, :u, :g, :c, :at)")
                    .param("s", seriesId).param("u", Long.valueOf(up[0])).param("g", game).param("c", Long.valueOf(up[1]))
                    .param("at", Timestamp.from(clock.instant())).update();
        }
    }

    // ------------------------------------------------------------------ the cards

    @Override
    public String apply(String effect, PlayContext c) {
        CardGame g = heroes.cardGame(c.seriesId());
        Long me = c.userId();
        Long them = c.opponentId();
        int game = g.game();
        String my = name(me);
        String their = name(them);
        List<Long> mine = heroes.handFor(c.seriesId(), me, game);
        switch (effect) {
            case "reroll", "clutch" -> {
                heroes.setHand(c.seriesId(), me, game, heroes.deal(g.series(), me, game, g.role(), TournamentHeroes.HAND_SIZE, mine));
                return my + " threw their hand back for three new heroes.";
            }
            case "fourth" -> {
                grow(g, me, mine, mine.size() + 1);
                return my + " drew a fourth hero.";
            }
            case "rampage" -> {
                grow(g, me, mine, Math.max(5, mine.size()));
                return my + "'s hand grew to five heroes.";
            }
            case "secondwind" -> {
                List<Long> played = heroes.playedInTournament(c.tournamentId(), me);
                Long back = c.heroId() != null ? c.heroId() : played.stream().filter(h -> !mine.contains(h)).findFirst().orElse(null);
                if (back == null || !played.contains(back)) throw ApiException.conflict("CANT_PLAY", "You haven't played a hero in this tournament yet.");
                if (mine.contains(back)) throw ApiException.conflict("CANT_PLAY", "That hero is in your hand already.");
                List<Long> next = new ArrayList<>(mine);
                next.add(back);
                heroes.setHand(c.seriesId(), me, game, next);
                return my + " brought back a hero they played.";
            }
            case "peek" -> {
                return my + " looked at " + their + "'s hand.";
            }
            case "steal", "sabotage", "copycat" -> {
                List<Long> backs = unpickedOf(c.seriesId(), them, game);
                List<Long> theirs = heroes.handFor(c.seriesId(), them, game);
                if (backs.isEmpty()) throw ApiException.conflict("CANT_PLAY", "They have no hero left to take.");
                if (!effect.equals("copycat") && theirs.size() < 2) throw ApiException.conflict("CANT_PLAY", "They only have one hero left.");
                int at = c.position() != null && c.position() >= 1 && c.position() <= backs.size() ? c.position() - 1 : random.nextInt(backs.size());
                Long hero = backs.get(at);
                if (!effect.equals("copycat")) {
                    List<Long> left = new ArrayList<>(theirs);
                    left.remove(hero);
                    heroes.setHand(c.seriesId(), them, game, left);
                }
                if (!effect.equals("sabotage") && !mine.contains(hero)) {
                    List<Long> next = new ArrayList<>(mine);
                    next.add(hero);
                    heroes.setHand(c.seriesId(), me, game, next);
                }
                return switch (effect) {
                    case "steal" -> my + " took a hero from " + their + "'s hand.";
                    case "sabotage" -> my + " struck a hero from " + their + "'s hand.";
                    default -> my + " copied one of " + their + "'s heroes.";
                };
            }
            case "swap" -> {
                List<Long> theirs = heroes.handFor(c.seriesId(), them, game);
                heroes.setHand(c.seriesId(), me, game, theirs);
                heroes.setHand(c.seriesId(), them, game, mine);
                heroes.clearPick(c.seriesId(), me, game);
                heroes.clearPick(c.seriesId(), them, game);
                return my + " swapped hands with " + their + ". Both pick again.";
            }
            case "taunt" -> {
                return my + " taunted " + their + ": " + their + " picks first.";
            }
            case "call", "veto" -> {
                List<String> active = engine.activeRoles(c.leagueId());
                if (active.isEmpty() || g.role() == null) throw ApiException.conflict("CANT_PLAY", "This league plays without roles.");
                Set<String> used = new HashSet<>(g.view().roles().stream().filter(Objects::nonNull).toList());
                String role;
                if (effect.equals("call")) {
                    role = c.role();
                    if (role == null || !active.contains(role) || used.contains(role)) {
                        throw ApiException.badRequest("VALIDATION", "Choose a role this match hasn't had.");
                    }
                } else {
                    role = engine.drawRole(c.leagueId(), used);
                }
                engine.setRole(c.seriesId(), game, role);
                heroes.clearFrom(c.seriesId(), game);
                heroes.cardGame(c.seriesId());
                return effect.equals("call") ? my + " called the role: " + role + ". New hands for both."
                        : my + " vetoed " + g.role() + ": it's " + role + " now. New hands for both.";
            }
            case "ward" -> {
                return my + " raised a Ward.";
            }
            case "shield" -> {
                String side = me.equals(g.series().getPlayer1Id()) ? "head_start1" : "head_start2";
                jdbc.sql("update tournament_series set " + side + " = " + side + " + 1 where id = :s").param("s", c.seriesId()).update();
                return my + " raised a Shield: one win up.";
            }
            case "redo" -> {
                List<Long> ids = g.view().matchIds();
                Long last = ids.get(ids.size() - 1);
                jdbc.sql("update matches set deleted_at = :now where id = :m").param("now", Timestamp.from(clock.instant())).param("m", last).update();
                heroes.clearFrom(c.seriesId(), game - 1);
                events.record(c.leagueId(), me, "match.deleted", jdbc.sql("select id, match_no, season_id from matches where id = :m").param("m", last)
                        .query((rs, n) -> new MatchRemoved(rs.getLong(1), rs.getInt(2), rs.getLong(3))).single());
                play.refresh(c.tournamentId(), me);
                return my + " wiped the last game: it's played again, same role, new hands.";
            }
            default -> throw ApiException.conflict("CANT_PLAY", "That card isn't played in a game.");
        }
    }

    /** Adds heroes to a hand until it has size. */
    private void grow(CardGame g, Long userId, List<Long> hand, int size) {
        if (hand.size() >= size) return;
        List<Long> next = new ArrayList<>(hand);
        next.addAll(heroes.deal(g.series(), userId, g.game(), g.role(), size - hand.size(), hand));
        heroes.setHand(g.series().getId(), userId, g.game(), next);
    }

    /** The heroes of a player's hand they haven't picked, in hand order (the backs a blind card chooses from). */
    private List<Long> unpickedOf(Long seriesId, Long userId, int game) {
        Long pick = heroes.pickFor(seriesId, userId, game);
        return heroes.handFor(seriesId, userId, game).stream().filter(h -> !h.equals(pick)).toList();
    }

    private String name(Long userId) {
        return jdbc.sql("select name from users where id = :u").param("u", userId).query(String.class).optional().orElse("Someone");
    }
}
