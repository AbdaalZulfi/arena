package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Forced Hand (called Gauntlet until 2027-01-01, as its key still is): the hero you point at, blind, is the one your opponent plays: the rest of their hand is gone,
 * and a pick they had made comes back.
 */
@Component
public class GauntletPower extends BlindPickPower {

    public GauntletPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
    }

    @Override
    public String key() {
        return "gauntlet";
    }

    @Override
    protected String nothingLeft() {
        return "They have no hero left to point at.";
    }

    @Override
    protected boolean needsTwo() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        Long hero = pointedAt(g);
        int game = g.game();
        for (Long other : heroes.handFor(g.seriesId(), g.opponentId(), game)) {
            if (!other.equals(hero)) g.effects().hero(Kind.HERO_TAKEN, g.opponentId(), other);
        }
        heroes.setHand(g.seriesId(), g.opponentId(), game, List.of(hero));
        heroes.clearPick(g.seriesId(), g.opponentId(), game);
        return g.me() + " forced " + g.them() + "'s hand: " + g.them() + " plays the hero " + g.me() + " pointed at.";
    }
}
