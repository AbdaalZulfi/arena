package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Second wind: a hero you already played this tournament comes back into your hand. Which one is drawn,
 * never chosen (owner 2026-12-18): at random from the ones of this game's role, or from all of them when
 * none is of that role.
 */
@Component
public class SecondWindPower extends MlbbGamePower {

    private final TournamentHeroes heroes;
    private final RandomGenerator random;

    public SecondWindPower(TournamentHeroes heroes, RandomGenerator random) {
        this.heroes = heroes;
        this.random = random;
    }

    /** One of candidates at random: one that's also in ofRole when there is one. Null when there's none at all. */
    public static Long pick(List<Long> candidates, List<Long> ofRole, RandomGenerator random) {
        List<Long> first = candidates.stream().filter(ofRole::contains).toList();
        List<Long> from = first.isEmpty() ? candidates : first;
        return from.isEmpty() ? null : from.get(random.nextInt(from.size()));
    }

    @Override
    public boolean answerableAfter() {
        return true;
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
        List<Long> candidates = played.stream().distinct().filter(h -> !mine.contains(h)).toList();
        Long back = pick(candidates, heroes.ofRole(candidates, heroes.cardGame(g.seriesId()).role()), random);
        if (back == null) throw ApiException.conflict("CANT_PLAY", "Every hero you've played is in your hand already.");
        List<Long> next = new ArrayList<>(mine);
        next.add(back);
        heroes.setHand(g.seriesId(), g.userId(), game, next);
        g.effects().hero(Kind.HERO_ADDED, g.userId(), back);
        return g.me() + " brought back a hero they played.";
    }
}
