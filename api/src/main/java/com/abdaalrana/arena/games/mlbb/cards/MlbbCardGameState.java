package com.abdaalrana.arena.games.mlbb.cards;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.CardGameState;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * An MLBB tournament game as cards see it: who has picked, the heroes they haven't, and the rules the
 * spell cards put on the game.
 */
@Component
public class MlbbCardGameState implements CardGameState {

    private final TournamentHeroes heroes;
    private final JdbcClient jdbc;

    public MlbbCardGameState(TournamentHeroes heroes, JdbcClient jdbc) {
        this.heroes = heroes;
        this.jdbc = jdbc;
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

    /**
     * The battle spell and item rules on a game, as they stand: the newest spell card wins (my call
     * 2026-12-18). Being made to take a spell replaces what you had to take and lifts a ban on it; a ban on
     * the spell you had to take frees you from taking it. An item to buy stands beside whatever the spells say.
     */
    @Override
    public List<Rule> rules(Long seriesId, int game) {
        List<Rule> rows = jdbc.sql("""
                select e.user_id, e.kind, e.detail from card_effects e join card_plays p on p.id = e.play_id
                where p.series_id = :s and p.game = :g and p.state = 'applied' and e.kind in ('must_take', 'cant_take', 'must_buy', 'kill_up', 'first_kill')
                  and e.user_id is not null and e.detail is not null
                order by e.id""")
                .param("s", seriesId).param("g", game)
                .query((rs, n) -> new Rule(rs.getLong(1), rs.getString(2), rs.getString(3))).list();
        Map<Long, String> must = new LinkedHashMap<>();
        Map<Long, List<String>> cant = new LinkedHashMap<>();
        Map<Long, String> buy = new LinkedHashMap<>();
        List<Rule> kills = new ArrayList<>();
        for (Rule r : rows) {
            // Rules counted in kills stand beside the spell and item rules, once each per player.
            if ("kill_up".equals(r.kind()) || "first_kill".equals(r.kind())) {
                if (kills.stream().noneMatch(k -> k.kind().equals(r.kind()) && k.userId().equals(r.userId()))) kills.add(r);
                continue;
            }
            if ("must_buy".equals(r.kind())) {
                buy.put(r.userId(), r.what());
                continue;
            }
            List<String> banned = cant.computeIfAbsent(r.userId(), k -> new ArrayList<>());
            if ("must_take".equals(r.kind())) {
                must.put(r.userId(), r.what());
                banned.remove(r.what());
            } else {
                if (!banned.contains(r.what())) banned.add(r.what());
                if (r.what().equals(must.get(r.userId()))) must.remove(r.userId());
            }
        }
        List<Rule> out = new ArrayList<>();
        must.forEach((u, what) -> out.add(new Rule(u, "must_take", what)));
        // Made to take one spell: what else is banned says nothing more.
        cant.forEach((u, list) -> {
            if (!must.containsKey(u)) list.forEach(what -> out.add(new Rule(u, "cant_take", what)));
        });
        buy.forEach((u, what) -> out.add(new Rule(u, "must_buy", what)));
        out.addAll(kills);
        return out;
    }
}
