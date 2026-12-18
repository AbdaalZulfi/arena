package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;

/** Swap: you trade hands with your opponent, without seeing theirs first; both pick again. */
@Component
public class SwapPower extends MlbbGamePower {

    private final TournamentHeroes heroes;

    public SwapPower(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    @Override
    public String key() {
        return "swap";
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
    public String apply(GameContext g) {
        int game = heroes.cardGame(g.seriesId()).game();
        List<Long> mine = heroes.handFor(g.seriesId(), g.userId(), game);
        List<Long> theirs = heroes.handFor(g.seriesId(), g.opponentId(), game);
        heroes.setHand(g.seriesId(), g.userId(), game, theirs);
        heroes.setHand(g.seriesId(), g.opponentId(), game, mine);
        heroes.clearPick(g.seriesId(), g.userId(), game);
        heroes.clearPick(g.seriesId(), g.opponentId(), game);
        g.effects().to(Kind.HANDS_SWAPPED, g.opponentId());
        return g.me() + " swapped hands with " + g.them() + ". Both pick again.";
    }
}
