package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.random.RandomGenerator;

import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * A card that points, blind, at one of the heroes your opponent hasn't picked (Steal, Sabotage, Copycat,
 * Forced Hand): you choose a face-down position, or one is chosen at random (a Mirror bounces it back with
 * no position). Never their pick. The line never says which hero.
 */
public abstract class BlindPickPower extends MlbbGamePower {

    protected final TournamentHeroes heroes;
    private final MlbbCardGameState state;
    private final RandomGenerator random;

    protected BlindPickPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        this.heroes = heroes;
        this.state = state;
        this.random = random;
    }

    /** Why it can't be played when they have no hero left that isn't their pick. */
    protected abstract String nothingLeft();

    /** It leaves their hand smaller, so it needs them to hold two heroes. */
    protected abstract boolean needsTwo();

    /** It takes a hero out of their hand (Steal, Sabotage, Forced Hand): what Revive answers. */
    public boolean removes() {
        return needsTwo();
    }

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
        if (state.unpickedOf(g.seriesId(), g.opponentId(), g.game()).isEmpty()) return nothingLeft();
        if (needsTwo() && heroes.handFor(g.seriesId(), g.opponentId(), g.game()).size() < 2) return "They only have one hero left.";
        return null;
    }

    /** The hero pointed at. Throws an ApiException when there's none to point at. */
    protected Long pointedAt(GameContext g) {
        heroes.cardGame(g.seriesId());
        String why = why(g);
        if (why != null) throw ApiException.conflict("CANT_PLAY", why);
        List<Long> backs = state.unpickedOf(g.seriesId(), g.opponentId(), g.game());
        int at = g.position() != null && g.position() >= 1 && g.position() <= backs.size() ? g.position() - 1 : random.nextInt(backs.size());
        return backs.get(at);
    }
}
