package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;

/** A card that deals more heroes into your hand (Fourth card, Rampage). */
public abstract class GrowHandPower extends MlbbGamePower {

    private final TournamentHeroes heroes;

    protected GrowHandPower(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    /** How many heroes your hand has after it, from how many it has now. */
    protected abstract int size(int now);

    /** The line for the feed. */
    protected abstract String said(GameContext g);

    @Override
    public boolean answerableAfter() {
        return true;
    }

    @Override
    public String apply(GameContext g) {
        CardGame cg = heroes.cardGame(g.seriesId());
        List<Long> hand = heroes.handFor(g.seriesId(), g.userId(), cg.game());
        int size = size(hand.size());
        if (hand.size() < size) {
            List<Long> next = new ArrayList<>(hand);
            List<Long> dealt = heroes.deal(cg.series(), g.userId(), cg.game(), cg.role(), size - hand.size(), hand);
            next.addAll(dealt);
            heroes.setHand(g.seriesId(), g.userId(), cg.game(), next);
            dealt.forEach(h -> g.effects().hero(Kind.HERO_ADDED, g.userId(), h));
        }
        return said(g);
    }
}
