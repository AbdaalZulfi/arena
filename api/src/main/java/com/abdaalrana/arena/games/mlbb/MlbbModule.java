package com.abdaalrana.arena.games.mlbb;

import org.springframework.stereotype.Component;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.GameModule;
import com.abdaalrana.arena.games.GameRegistry;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRole;
import com.abdaalrana.arena.games.mlbb.roles.LeagueRoleRepository;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueRepository;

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

    public MlbbModule(GameRegistry games, LeagueRoleRepository roles, LeagueRepository leagues) {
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

    /** MLBB's tag: Role ID (digits) and Zone ID (digits), stored as "roleId:zoneId" (PLAN.md 11 step 3). */
    @Override
    public String accountExternalId(java.util.Map<String, String> fields) {
        String role = fields == null ? null : trim(fields.get("roleId"));
        String zone = fields == null ? null : trim(fields.get("zoneId"));
        if (role == null || !role.matches("\\d{4,12}")) {
            throw ApiException.badRequest("BAD_ROLE_ID", "Role ID is the number under your name in your game profile, 4 to 12 digits.");
        }
        if (zone == null || !zone.matches("\\d{1,6}")) {
            throw ApiException.badRequest("BAD_ZONE_ID", "Zone ID is the number in brackets next to your Role ID, up to 6 digits.");
        }
        return role + ":" + zone;
    }

    @Override
    public java.util.Map<String, String> accountFields(String externalId) {
        String[] parts = externalId == null ? new String[0] : externalId.split(":", 2);
        if (parts.length != 2) return java.util.Map.of();
        return java.util.Map.of("roleId", parts[0], "zoneId", parts[1]);
    }

    private static String trim(String s) {
        return s == null ? null : s.trim();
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
