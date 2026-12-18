package com.abdaalrana.arena.games.mlbb.cards.powers;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.GameContext;
import com.abdaalrana.arena.games.mlbb.cards.MlbbGamePower;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes;
import com.abdaalrana.arena.games.mlbb.tournaments.TournamentHeroes.CardGame;
import com.abdaalrana.arena.tournaments.TournamentEngine;

/**
 * A card that changes this game's role (Call the role, Veto): never to one the match has had, and both
 * hands are dealt again, so both pick again. It changes the game for both, so Mirror can't bounce it.
 */
public abstract class RoleChangePower extends MlbbGamePower {

    protected final TournamentEngine engine;
    private final TournamentHeroes heroes;

    protected RoleChangePower(TournamentEngine engine, TournamentHeroes heroes) {
        this.engine = engine;
        this.heroes = heroes;
    }

    /** The new role, from the league's roles, never one in used. Throws an ApiException when the choice is wrong. */
    protected abstract String newRole(GameContext g, List<String> active, Set<String> used);

    protected abstract String said(GameContext g, String before, String after);

    @Override
    public Target target() {
        return Target.OPPONENT;
    }

    @Override
    public String whyNot(GameContext g) {
        return engine.activeRoles(g.leagueId()).isEmpty() || g.view().currentRole() == null ? "This league plays without roles." : null;
    }

    /** The roles this match has had so far. */
    protected Set<String> used(GameContext g) {
        return new HashSet<>(heroes.cardGame(g.seriesId()).view().roles().stream().filter(Objects::nonNull).toList());
    }

    protected List<String> active(GameContext g) {
        return engine.activeRoles(g.leagueId());
    }

    @Override
    public String apply(GameContext g) {
        CardGame cg = heroes.cardGame(g.seriesId());
        String why = whyNot(g);
        if (why != null) throw com.abdaalrana.arena.common.ApiException.conflict("CANT_PLAY", why);
        Set<String> used = new HashSet<>(cg.view().roles().stream().filter(Objects::nonNull).toList());
        String role = newRole(g, engine.activeRoles(g.leagueId()), used);
        engine.setRole(g.seriesId(), cg.game(), role);
        g.effects().role(role);
        heroes.clearFrom(g.seriesId(), cg.game());
        heroes.cardGame(g.seriesId());
        return said(g, cg.role(), role);
    }
}
