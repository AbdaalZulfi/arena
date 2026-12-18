package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * A blind pick that takes or copies the hero (Steal, Sabotage, Copycat): it may leave their hand and may
 * go into yours.
 */
public abstract class TakeAHeroPower extends BlindPickPower {

    protected TakeAHeroPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        super(heroes, state, random);
    }

    /** It leaves their hand. */
    protected abstract boolean takes();

    /** It goes into yours. */
    protected abstract boolean keeps();

    protected abstract String said(GameContext g);

    @Override
    protected String nothingLeft() {
        return "They have no hero left to take.";
    }

    @Override
    protected boolean needsTwo() {
        return takes();
    }

    @Override
    public String apply(GameContext g) {
        Long hero = pointedAt(g);
        int game = g.game();
        if (takes()) {
            List<Long> left = new ArrayList<>(heroes.handFor(g.seriesId(), g.opponentId(), game));
            left.remove(hero);
            heroes.setHand(g.seriesId(), g.opponentId(), game, left);
            g.effects().hero(Kind.HERO_TAKEN, g.opponentId(), hero);
        } else {
            // Still theirs: written down so their hand can mark which one (owner 2026-12-18).
            g.effects().hero(Kind.HERO_COPIED, g.opponentId(), hero);
        }
        List<Long> mine = heroes.handFor(g.seriesId(), g.userId(), game);
        if (keeps() && !mine.contains(hero)) {
            List<Long> next = new ArrayList<>(mine);
            next.add(hero);
            heroes.setHand(g.seriesId(), g.userId(), game, next);
            g.effects().hero(Kind.HERO_ADDED, g.userId(), hero);
        }
        return said(g);
    }
}
