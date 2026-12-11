package com.abdaalrana.arena.games.mlbb.matches;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.leagues.League;
import com.abdaalrana.arena.leagues.LeagueReadService;
import com.abdaalrana.arena.leagues.Season;
import com.abdaalrana.arena.users.UserRepository;

/**
 * "Export season as CSV" (PLAN.md 8.6). Same columns as seed/mlbb/matches.csv plus created_at, so
 * an export can be read back by the seed format.
 */
@RestController
public class ExportController {

    private final MlbbModule module;
    private final LeagueReadService reads;
    private final MatchRepository matches;
    private final UserRepository users;
    private final CharacterRepository characters;

    public ExportController(MlbbModule module, LeagueReadService reads, MatchRepository matches, UserRepository users,
            CharacterRepository characters) {
        this.module = module;
        this.reads = reads;
        this.matches = matches;
        this.users = users;
        this.characters = characters;
    }

    @GetMapping(path = "/v1/mlbb/leagues/{leagueId}/export/seasons/{seasonId}.csv", produces = "text/csv")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> seasonCsv(@PathVariable Long leagueId, @PathVariable Long seasonId) {
        League league = module.requireLeague(leagueId);
        Season season = reads.requireSeason(leagueId, seasonId);
        Map<Long, String> playerNames = new HashMap<>();
        users.findAll().forEach(u -> playerNames.put(u.getId(), u.getName()));
        Map<Long, String> heroNames = new HashMap<>();
        characters.findByGameIdOrderByNameAsc(league.getGameId()).forEach(c -> heroNames.put(c.getId(), c.getName()));

        StringBuilder csv = new StringBuilder("match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills,battle_id,created_at\n");
        List<Match> rows = matches.findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(season.getId());
        for (Match m : rows) {
            csv.append(m.getMatchNo()).append(',')
                    .append(cell(m.getRole())).append(',')
                    .append(cell(playerNames.get(m.getPlayer1Id()))).append(',')
                    .append(cell(heroNames.get(m.getCharacter1Id()))).append(',')
                    .append(cell(playerNames.get(m.getPlayer2Id()))).append(',')
                    .append(cell(heroNames.get(m.getCharacter2Id()))).append(',')
                    .append(cell(playerNames.get(m.getWinnerId()))).append(',')
                    .append(m.getScore1()).append(',')
                    .append(m.getScore2()).append(',')
                    .append(cell(m.getExternalRef())).append(',')
                    .append(m.getCreatedAt()).append('\n');
        }
        String filename = (league.getName() + "-" + season.getName()).toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "") + ".csv";
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build().toString())
                .body(csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** RFC 4180 quoting, and a leading ' on values a spreadsheet would run as a formula. */
    static String cell(String value) {
        if (value == null) return "";
        String v = value;
        if (!v.isEmpty() && "=+-@".indexOf(v.charAt(0)) >= 0) v = "'" + v;
        if (v.contains(",") || v.contains("\"") || v.contains("\n") || v.contains("\r")) {
            v = "\"" + v.replace("\"", "\"\"") + "\"";
        }
        return v;
    }
}
