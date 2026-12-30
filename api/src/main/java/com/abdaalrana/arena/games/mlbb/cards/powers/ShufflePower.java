package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.List;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;

/** Shuffle: your opponent's hand is thrown back and dealt again, as many heroes as it had; a pick they had made comes back. */
@Component
public class ShufflePower extends MlbbGamePower {

    protected final TournamentHeroes heroes;

    public ShufflePower(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    @Override
    public String key() {
        return "shuffle";
    }

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public boolean mirrorable() {
        return true;
    }

    /** The role their new hand is dealt from: the round's. */
    protected String role(GameContext g, CardGame cg) {
        return cg.role();
    }

    /** Heroes their new hand takes first, where it can hold them. */
    protected List<Long> prefer(GameContext g) {
        return List.of();
    }

    protected String said(GameContext g) {
        return g.me() + " shuffled " + g.them() + "'s hand: dealt again.";
    }

    @Override
    public String apply(GameContext g) {
        CardGame cg = heroes.cardGame(g.seriesId());
        List<Long> theirs = heroes.handFor(g.seriesId(), g.opponentId(), cg.game());
        List<Long> dealt = heroes.deal(cg.series(), g.opponentId(), cg.game(), role(g, cg), Math.max(1, theirs.size()), theirs, prefer(g));
        heroes.setHand(g.seriesId(), g.opponentId(), cg.game(), dealt);
        heroes.clearPick(g.seriesId(), g.opponentId(), cg.game());
        theirs.forEach(h -> g.effects().hero(Kind.HERO_REMOVED, g.opponentId(), h));
        dealt.forEach(h -> g.effects().hero(Kind.HERO_ADDED, g.opponentId(), h));
        return said(g);
    }
}
