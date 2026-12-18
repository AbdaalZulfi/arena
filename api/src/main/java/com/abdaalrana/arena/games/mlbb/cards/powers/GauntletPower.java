package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbCardGameState;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/**
 * Gauntlet: you point, blind, at one of the heroes your opponent hasn't picked, and that's the hero they
 * play: the rest of their hand is gone, and a pick they had made comes back. The line never says which hero.
 */
@Component
public class GauntletPower extends MlbbGamePower {

    private final TournamentHeroes heroes;
    private final MlbbCardGameState state;
    private final RandomGenerator random;

    public GauntletPower(TournamentHeroes heroes, MlbbCardGameState state, RandomGenerator random) {
        this.heroes = heroes;
        this.state = state;
        this.random = random;
    }

    @Override
    public String key() {
        return "gauntlet";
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
        if (state.unpickedOf(g.seriesId(), g.opponentId(), g.game()).isEmpty()) return "They have no hero left to point at.";
        if (heroes.handFor(g.seriesId(), g.opponentId(), g.game()).size() < 2) return "They only have one hero left.";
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
        for (Long other : heroes.handFor(g.seriesId(), g.opponentId(), game)) {
            if (!other.equals(hero)) g.effects().hero(Kind.HERO_TAKEN, g.opponentId(), other);
        }
        heroes.setHand(g.seriesId(), g.opponentId(), game, List.of(hero));
        heroes.clearPick(g.seriesId(), g.opponentId(), game);
        return g.me() + " threw down the Gauntlet: " + g.them() + " plays the hero " + g.me() + " pointed at.";
    }
}
