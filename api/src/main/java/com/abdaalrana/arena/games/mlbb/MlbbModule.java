package com.abdaalrana.arena.games.mlbb;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameModule;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.games.mlbb.matches.MatchTags;
import com.abdaalrana.arena.games.mlbb.matches.SeasonChampion;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRole;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRoleRepository;
import com.abdaalrana.arena.games.mlbb.tournaments.Horses;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueRepository;
import com.abdaalrana.arena.tags.TagCount;

/**
 * Mobile Legends, game module #1 (PLAN.md 1.1): 1v1 matches with heroes, kills and a wheel of roles.
 * Its endpoints live under /v1/mlbb/...; its tables are matches, characters and roles.
 */
@Component
public class MlbbModule implements GameModule {

    public static final String GAME_ID = "mlbb";

    private final GameRegistry games;
    private final LeagueRoleRepository roles;
    private final LeagueRepository leagues;
    private final JdbcClient jdbc;
    private final Horses horses;

    public MlbbModule(GameRegistry games, LeagueRoleRepository roles, LeagueRepository leagues, JdbcClient jdbc, Horses horses) {
        this.horses = horses;
        this.jdbc = jdbc;
        this.games = games;
        this.roles = roles;
        this.leagues = leagues;
    }

    @Override
    public String gameId() {
        return GAME_ID;
    }

    /** A new MLBB league starts with the game's default wheel roles. */
    @Override
    public void onLeagueCreated(League league) {
        GameDefinition game = definition();
        for (int i = 0; i < game.defaultRoles().size(); i++) {
            GameDefinition.RoleDefault r = game.defaultRoles().get(i);
            roles.save(new LeagueRole(league.getId(), r.name(), i, r.color(), r.icon()));
        }
    }

    /**
     * The heroes banned in every tournament (games/mlbb.json, tournamentBans: the ones MLBB's own 1v1 mode
     * bans; owner 2026-12-18), as ids. A name that isn't a hero is left out.
     */
    public List<Long> standingBans() {
        List<String> names = definition().tournamentBans();
        if (names == null || names.isEmpty()) return List.of();
        return jdbc.sql("select id from characters where game_id = :g and name in (:names) order by id")
                .param("g", GAME_ID).param("names", names).query(Long.class).list();
    }

    /** Every tournament starts with the game's own bans, also one Arena announces by itself. */
    @Override
    public void onTournamentCreated(Long tournamentId) {
        for (Long hero : standingBans()) {
            jdbc.sql("insert into mlbb_tournament_bans (tournament_id, character_id) values (:t, :c) on conflict do nothing")
                    .param("t", tournamentId).param("c", hero).update();
        }
    }

    /**
     * A new step in The Climb is another number of heroes, so the hands dealt for the old one go back, the
     * pick too. Not where both heroes are in (they have been shown, the game is on) or a power card was
     * played: those games stay as they are.
     */
    @Override
    public boolean onStepChanged(Collection<Long> seriesIds, Long userId) {
        List<Long> fresh = jdbc.sql("select id from tournament_series where id in (:ids) order by id for update")
                .param("ids", seriesIds).query(Long.class).list().stream()
                .filter(id -> jdbc.sql("""
                        select (select count(*) from mlbb_hand_picks where series_id = :s) < 2
                           and not exists (select 1 from card_plays where series_id = :s and state <> 'cancelled')""")
                        .param("s", id).query(Boolean.class).single())
                .toList();
        if (fresh.isEmpty()) return false;
        jdbc.sql("delete from mlbb_hands where series_id in (:ids) and user_id = :u").param("ids", fresh).param("u", userId).update();
        return jdbc.sql("delete from mlbb_hand_picks where series_id in (:ids) and user_id = :u").param("ids", fresh).param("u", userId).update() > 0;
    }

    /** The Joust: the hero the loser of a charged game played is the winner's to ride in their next game. */
    @Override
    public void onChargesSettled(Long tournamentId) {
        horses.settle(tournamentId);
    }

    /** Who has picked their hero, and when (never which). */
    @Override
    public Optional<Map<Long, Map<Long, Instant>>> readyForSeries(Collection<Long> seriesIds) {
        Map<Long, Map<Long, Instant>> out = new HashMap<>();
        if (!seriesIds.isEmpty()) {
            jdbc.sql("select series_id, user_id, locked_at from mlbb_hand_picks where series_id in (:ids)")
                    .param("ids", seriesIds)
                    .query(rs -> {
                        out.computeIfAbsent(rs.getLong(1), k -> new HashMap<>()).put(rs.getLong(2), rs.getTimestamp(3).toInstant());
                    });
        }
        return Optional.of(out);
    }

    @Override
    public Optional<Long> seasonChampion(Long seasonId) {
        return SeasonChampion.of(jdbc.sql("""
                select player1_id, player2_id, winner_id, score1, score2 from matches
                where season_id = :s and deleted_at is null order by match_no""")
                .param("s", seasonId)
                .query((rs, n) -> new SeasonChampion.Played(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getInt(4), rs.getInt(5)))
                .list());
    }

    @Override
    public List<TagCount> tags(Long leagueId) {
        return MatchTags.of(jdbc.sql("""
                select player1_id, player2_id, winner_id, score1, score2, character1_id, character2_id, role from matches
                where league_id = :l and deleted_at is null order by created_at, id""")
                .param("l", leagueId)
                .query((rs, n) -> new MatchTags.Played(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getInt(4), rs.getInt(5),
                        rs.getLong(6), rs.getLong(7), rs.getString(8)))
                .list());
    }

    public GameDefinition definition() {
        return games.find(GAME_ID).orElseThrow(() -> new IllegalStateException("games/mlbb.json is missing"));
    }

    /** The league, if it exists and is an MLBB league; 404 otherwise, so module routes never touch other games. */
    public League requireLeague(Long leagueId) {
        return leagues.findById(leagueId).filter(l -> GAME_ID.equals(l.getGameId()))
                .orElseThrow(() -> ApiException.notFound("League"));
    }
}
