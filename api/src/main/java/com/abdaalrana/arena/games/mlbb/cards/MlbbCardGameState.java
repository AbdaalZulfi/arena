package com.abdaalrana.arena.games.mlbb.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.CardGameState;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;
import com.abdaalrana.arena.tournaments.TournamentEngine;
import com.abdaalrana.arena.tournaments.TournamentSeries;

/**
 * An MLBB tournament game as cards see it: who has picked, the heroes they haven't, and the game's
 * hands, picks and role kept as a line so a card can be undone (Freeze, Mirror).
 */
@Component
public class MlbbCardGameState implements CardGameState {

    private final TournamentHeroes heroes;
    private final TournamentEngine engine;
    private final JdbcClient jdbc;
    private final Clock clock;

    public MlbbCardGameState(TournamentHeroes heroes, TournamentEngine engine, JdbcClient jdbc, Clock clock) {
        this.heroes = heroes;
        this.engine = engine;
        this.jdbc = jdbc;
        this.clock = clock;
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
    public void unlock(Long seriesId, Long userId, int game) {
        jdbc.sql("delete from mlbb_hand_picks where series_id = :s and user_id = :u and game = :g")
                .param("s", seriesId).param("u", userId).param("g", game).update();
    }

    @Override
    public int unpicked(Long seriesId, Long userId, int game) {
        heroes.cardGame(seriesId);
        return unpickedOf(seriesId, userId, game).size();
    }

    /** The heroes of a player's hand they haven't picked, in hand order (the backs a blind card chooses from). */
    public List<Long> unpickedOf(Long seriesId, Long userId, int game) {
        Long pick = heroes.pickFor(seriesId, userId, game);
        return heroes.handFor(seriesId, userId, game).stream().filter(h -> !h.equals(pick)).toList();
    }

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
    public void restoreFor(Long seriesId, Long userId, int game, String snapshot) {
        if (snapshot == null) return;
        List<Long> hand = new ArrayList<>();
        for (String e : snapshot.split("\\|", -1)[1].split(",")) {
            if (e.isEmpty()) continue;
            String[] up = e.split(":");
            if (Long.valueOf(up[0]).equals(userId)) hand.add(Long.valueOf(up[1]));
        }
        heroes.setHand(seriesId, userId, game, hand);
        heroes.clearPick(seriesId, userId, game);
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
}
