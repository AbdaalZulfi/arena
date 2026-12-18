package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Second wind: a hero you already played this tournament comes back into your hand (the latest, or the one you choose). */
@Component
public class SecondWindPower extends MlbbGamePower {

    private final TournamentHeroes heroes;

    public SecondWindPower(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    @Override
    public String key() {
        return "secondwind";
    }

    @Override
    public String whyNot(GameContext g) {
        return heroes.playedInTournament(g.tournamentId(), g.userId()).isEmpty() ? "You haven't played a hero in this tournament yet." : null;
    }

    @Override
    public String apply(GameContext g) {
        int game = g.game();
        List<Long> mine = heroes.handFor(g.seriesId(), g.userId(), game);
        List<Long> played = heroes.playedInTournament(g.tournamentId(), g.userId());
        Long back = g.heroId() != null ? g.heroId() : played.stream().filter(h -> !mine.contains(h)).findFirst().orElse(null);
        if (back == null || !played.contains(back)) throw ApiException.conflict("CANT_PLAY", "You haven't played a hero in this tournament yet.");
        if (mine.contains(back)) throw ApiException.conflict("CANT_PLAY", "That hero is in your hand already.");
        List<Long> next = new ArrayList<>(mine);
        next.add(back);
        heroes.setHand(g.seriesId(), g.userId(), game, next);
        g.effects().hero(Kind.HERO_ADDED, g.userId(), back);
        return g.me() + " brought back a hero they played.";
    }
}
