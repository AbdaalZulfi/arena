package com.abdaalrana.arena.games.mlbb.seed;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.games.GameDefinition;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterEntity;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.games.mlbb.matches.Match;
import com.abdaalrana.arena.games.mlbb.matches.MatchRepository;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueMember;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.leagues.LeagueRepository;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.users.UserAccount;
import com.abdaalrana.arena.users.UserRepository;

/**
 * The one-time import of Seven Sins (PLAN.md 6.5). Idempotent: every step skips data that already
 * exists. One transaction: an unknown hero or player fails the whole seed with the row number.
 */
@Service
public class SeedService {

    static final String GAME_ID = "mlbb";
    static final String LEAGUE_NAME = "Seven Sins";
    static final List<String> PLAYERS = List.of("Abdaal", "Rauf", "Arsalan");
    static final String SEASON_NAME = "Season 1";
    static final String MATCHES_CSV = "seed/mlbb/matches.csv";

    private final MlbbModule module;
    private final CharacterRepository characters;
    private final UserRepository users;
    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;
    private final SeasonRepository seasons;
    private final MatchRepository matches;

    public SeedService(MlbbModule module, CharacterRepository characters, UserRepository users,
            LeagueRepository leagues, LeagueMemberRepository members, SeasonRepository seasons,
            MatchRepository matches) {
        this.module = module;
        this.characters = characters;
        this.users = users;
        this.leagues = leagues;
        this.members = members;
        this.seasons = seasons;
        this.matches = matches;
    }

    public record Report(int charactersCreated, int playersCreated, boolean leagueCreated, int matchesImported) {
    }

    @Transactional
    public Report run() {
        GameDefinition game = module.definition();

        int charactersCreated = 0;
        Map<String, Long> heroIds = new HashMap<>();
        for (SeedCsv.Row row : SeedCsv.read(game.seedCharacters())) {
            String name = row.get("name");
            String role = row.get("role");
            if (name.isEmpty() || role.isEmpty()) throw bad(game.seedCharacters(), row, "name and role are required");
            CharacterEntity hero = characters.findByGameIdAndName(GAME_ID, name).orElse(null);
            if (hero == null) {
                hero = characters.save(new CharacterEntity(GAME_ID, name, role));
                charactersCreated++;
            }
            heroIds.put(name, hero.getId());
        }

        int playersCreated = 0;
        Map<String, Long> playerIds = new HashMap<>();
        for (String name : PLAYERS) {
            UserAccount player = users.findByName(name).orElse(null);
            if (player == null) {
                player = users.save(new UserAccount(name));
                playersCreated++;
            }
            playerIds.put(name, player.getId());
        }

        boolean leagueCreated = false;
        League league = leagues.findByGameIdAndName(GAME_ID, LEAGUE_NAME).orElse(null);
        if (league == null) {
            league = leagues.save(new League(GAME_ID, LEAGUE_NAME));
            for (int i = 0; i < PLAYERS.size(); i++) {
                members.save(new LeagueMember(league.getId(), playerIds.get(PLAYERS.get(i)), i));
            }
            seasons.save(new Season(league.getId(), SEASON_NAME, true));
            module.onLeagueCreated(league); // the default wheel roles
            leagueCreated = true;
        }

        Long leagueId = league.getId();
        Season season = seasons.findByLeagueIdAndCurrentTrue(leagueId)
                .orElseThrow(() -> new IllegalStateException(LEAGUE_NAME + " has no current season"));
        int imported = 0;
        if (matches.countBySeasonId(season.getId()) == 0) {
            for (SeedCsv.Row row : SeedCsv.read(MATCHES_CSV)) {
                matches.save(toMatch(row, leagueId, season.getId(), playerIds, heroIds));
                imported++;
            }
        }
        return new Report(charactersCreated, playersCreated, leagueCreated, imported);
    }

    private static Match toMatch(SeedCsv.Row row, Long leagueId, Long seasonId, Map<String, Long> playerIds,
            Map<String, Long> heroIds) {
        Match m = new Match();
        m.setLeagueId(leagueId);
        m.setSeasonId(seasonId);
        m.setMatchNo(parseInt(row, "match_no"));
        m.setRole(blankToNull(row.get("role")));
        m.setPlayer1Id(lookup(playerIds, row, "player1"));
        m.setPlayer2Id(lookup(playerIds, row, "player2"));
        m.setWinnerId(lookup(playerIds, row, "winner"));
        m.setCharacter1Id(row.get("hero1").isEmpty() ? null : lookup(heroIds, row, "hero1"));
        m.setCharacter2Id(row.get("hero2").isEmpty() ? null : lookup(heroIds, row, "hero2"));
        m.setScore1(parseInt(row, "p1_kills"));
        m.setScore2(parseInt(row, "p2_kills"));
        m.setExternalRef(blankToNull(row.get("battle_id")));
        m.setSource("seed");
        if (m.getPlayer1Id().equals(m.getPlayer2Id())) throw bad(MATCHES_CSV, row, "player1 equals player2");
        if (!m.getWinnerId().equals(m.getPlayer1Id()) && !m.getWinnerId().equals(m.getPlayer2Id())) {
            throw bad(MATCHES_CSV, row, "winner is not one of the players");
        }
        return m;
    }

    private static Long lookup(Map<String, Long> ids, SeedCsv.Row row, String column) {
        Long id = ids.get(row.get(column));
        if (id == null) throw bad(MATCHES_CSV, row, column + " '" + row.get(column) + "' is unknown");
        return id;
    }

    private static int parseInt(SeedCsv.Row row, String column) {
        try {
            int value = Integer.parseInt(row.get(column));
            if (value < 0) throw bad(MATCHES_CSV, row, column + " is negative");
            return value;
        } catch (NumberFormatException e) {
            throw bad(MATCHES_CSV, row, column + " is not a number");
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    private static IllegalStateException bad(String file, SeedCsv.Row row, String problem) {
        return new IllegalStateException(file + " line " + row.line() + ": " + problem);
    }
}
