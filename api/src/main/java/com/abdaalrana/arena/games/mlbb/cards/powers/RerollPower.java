package com.abdaalrana.arena.games.mlbb.cards.powers;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;

/** Reroll: your hand back for as many new heroes of the game's role, none of the ones you had. */
@Component
public class RerollPower extends MlbbGamePower {

    protected final TournamentHeroes heroes;

    public RerollPower(TournamentHeroes heroes) {
        this.heroes = heroes;
    }

    @Override
    public boolean answerable() {
        return true;
    }

    @Override
    public String key() {
        return "reroll";
    }

    @Override
    public String apply(GameContext g) {
        CardGame cg = heroes.cardGame(g.seriesId());
        var mine = heroes.handFor(g.seriesId(), g.userId(), cg.game());
        var dealt = heroes.deal(cg.series(), g.userId(), cg.game(), cg.role(), heroes.handSize(g.tournamentId(), g.userId()), mine);
        heroes.setHand(g.seriesId(), g.userId(), cg.game(), dealt);
        mine.forEach(h -> g.effects().hero(Kind.HERO_REMOVED, g.userId(), h));
        dealt.forEach(h -> g.effects().hero(Kind.HERO_ADDED, g.userId(), h));
        return g.me() + " threw their hand back for new heroes.";
    }
}
