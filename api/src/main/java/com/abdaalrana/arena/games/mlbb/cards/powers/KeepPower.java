package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.ArrayList;
import java.util.List;
import java.util.random.RandomGenerator;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;

/**
 * Keep: one hero of your hand stays, the one you choose as you play the card, and the rest are thrown back
 * for as many new ones. Landing on the other player (Switcheroo, Leech), the hero kept is drawn, blind.
 */
@Component
public class KeepPower extends MlbbGamePower {

    private final TournamentHeroes heroes;
    private final RandomGenerator random;

    public KeepPower(TournamentHeroes heroes, RandomGenerator random) {
        this.heroes = heroes;
        this.random = random;
    }

    @Override
    public String key() {
        return "keep";
    }

    @Override
    public boolean answerable() {
        return true;
    }

    @Override
    public Choose choose() {
        return Choose.OWN_HERO;
    }

    @Override
    public String whyNot(GameContext g) {
        return heroes.handFor(g.seriesId(), g.userId(), heroes.cardGame(g.seriesId()).game()).size() < 2 ? "You only have one hero." : null;
    }

    @Override
    public void check(GameContext g) {
        if (g.heroId() != null && !heroes.handFor(g.seriesId(), g.userId(), heroes.cardGame(g.seriesId()).game()).contains(g.heroId())) {
            throw ApiException.badRequest("VALIDATION", "Choose a hero of your hand.");
        }
    }

    @Override
    public String apply(GameContext g) {
        CardGame cg = heroes.cardGame(g.seriesId());
        List<Long> hand = heroes.handFor(g.seriesId(), g.userId(), cg.game());
        if (hand.isEmpty()) throw ApiException.conflict("CANT_PLAY", "You have no hero to keep.");
        check(g);
        Long kept = g.heroId() != null ? g.heroId() : hand.get(random.nextInt(hand.size()));
        List<Long> dealt = heroes.deal(cg.series(), g.userId(), cg.game(), cg.role(), hand.size() - 1, hand);
        List<Long> next = new ArrayList<>();
        next.add(kept);
        next.addAll(dealt);
        heroes.setHand(g.seriesId(), g.userId(), cg.game(), next);
        hand.stream().filter(h -> !h.equals(kept)).forEach(h -> g.effects().hero(Kind.HERO_REMOVED, g.userId(), h));
        dealt.forEach(h -> g.effects().hero(Kind.HERO_ADDED, g.userId(), h));
        return g.me() + " kept one hero and drew the rest again.";
    }
}
