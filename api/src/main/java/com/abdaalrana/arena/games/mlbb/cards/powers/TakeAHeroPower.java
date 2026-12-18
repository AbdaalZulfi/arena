package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * A card that picks blind from the heroes your opponent hasn't picked (Steal, Sabotage, Copycat): you
 * choose a face-down position, or one is chosen at random. It may take the hero from their hand and may
 * put it in yours. The line never says which hero.
 */
public abstract class TakeAHeroPower extends MlbbGamePower {

    private final TournamentHeroes heroes;
    private final MlbbCardGameState state;
    private final RandomGenerator random;

    protected TakeAHeroPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        this.heroes = heroes;
        this.state = state;
        this.random = random;
    }

    /** It leaves their hand. */
    protected abstract boolean takes();

    /** It goes into yours. */
    protected abstract boolean keeps();

    protected abstract String said(GameContext g);

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    @Override
    public Choose choose() {
        return Choose.THEIR_HERO;
    }

    @Override
    public String whyNot(GameContext g) {
        heroes.cardGame(g.seriesId());
        return why(g);
    }

    private String why(GameContext g) {
        if (state.unpickedOf(g.seriesId(), g.opponentId(), g.game()).isEmpty()) return "They have no hero left to take.";
        if (takes() && heroes.handFor(g.seriesId(), g.opponentId(), g.game()).size() < 2) return "They only have one hero left.";
        return null;
    }

    @Override
    public String apply(GameContext g) {
        int game = heroes.cardGame(g.seriesId()).game();
        String why = why(g);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        List<Long> backs = state.unpickedOf(g.seriesId(), g.opponentId(), game);
        int at = g.position() != null && g.position() >= 1 && g.position() <= backs.size() ? g.position() - 1 : random.nextInt(backs.size());
        Long hero = backs.get(at);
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
