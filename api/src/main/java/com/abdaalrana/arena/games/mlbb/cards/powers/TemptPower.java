package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Tempt: you take the hero you point at, blind, out of your opponent's hand, and one of yours, drawn blind,
 * goes into theirs. It changes both hands the same way, so a Mirror can't bounce it.
 */
@Component
public class TemptPower extends BlindPickPower {

    private final RandomGenerator random;

    public TemptPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
        this.random = random;
    }

    @Override
    public String key() {
        return "tempt";
    }

    @Override
    public boolean mirrorable() {
        return false;
    }

    @Override
    protected String nothingLeft() {
        return "They have no hero left to take.";
    }

    @Override
    protected boolean needsTwo() {
        return false;
    }

    /** A trade: their hand is no smaller for it, so Revive has nothing to bring back. */
    @Override
    public boolean removes() {
        return false;
    }

    @Override
    public String apply(GameContext g) {
        Long taken = pointedAt(g);
        int game = g.game();
        List<Long> mine = new ArrayList<>(heroes.handFor(g.seriesId(), g.userId(), game));
        List<Long> theirs = new ArrayList<>(heroes.handFor(g.seriesId(), g.opponentId(), game));
        List<Long> giveable = mine.stream().filter(h -> !theirs.contains(h)).toList();
        Long given = giveable.isEmpty() ? null : giveable.get(random.nextInt(giveable.size()));
        theirs.remove(taken);
        if (given != null) {
            mine.remove(given);
            theirs.add(given);
            g.effects().hero(Kind.HERO_TAKEN, g.userId(), given);
            g.effects().hero(Kind.HERO_ADDED, g.opponentId(), given);
        }
        // A hero you already hold can't join your hand twice: you draw another in its place, so the trade still leaves three.
        if (!mine.contains(taken)) mine.add(taken);
        else mine.addAll(heroes.deal(g.series(), g.userId(), game, heroes.cardGame(g.seriesId()).role(), 1, java.util.stream.Stream.concat(mine.stream(), theirs.stream()).toList()));
        heroes.setHand(g.seriesId(), g.userId(), game, mine);
        heroes.setHand(g.seriesId(), g.opponentId(), game, theirs);
        heroes.clearPick(g.seriesId(), g.userId(), game);
        g.effects().hero(Kind.HERO_TAKEN, g.opponentId(), taken);
        g.effects().hero(Kind.HERO_ADDED, g.userId(), taken);
        return g.me() + " tempted " + g.them() + ": a hero each way, blind.";
    }
}
