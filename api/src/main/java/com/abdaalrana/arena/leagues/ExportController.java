package com.abdaalrana.arena.leagues;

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

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.games.CharacterRepository;
import com.abdaalrana.arena.people.PersonRepository;

/**
 * "Export season as CSV" (PLAN.md 8.6). Same columns as seed/mlbb/matches.csv plus created_at, so
 * an export can be read back by the seed format.
 */
@RestController
public class ExportController {

    private final LeagueRepository leagues;
    private final SeasonRepository seasons;
    private final MatchRepository matches;
    private final PersonRepository people;
    private final CharacterRepository characters;

    public ExportController(LeagueRepository leagues, SeasonRepository seasons, MatchRepository matches,
            PersonRepository people, CharacterRepository characters) {
        this.leagues = leagues;
        this.seasons = seasons;
        this.matches = matches;
        this.people = people;
        this.characters = characters;
    }

    @GetMapping(path = "/v1/leagues/{leagueId}/export/seasons/{seasonId}.csv", produces = "text/csv")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> seasonCsv(@PathVariable Long leagueId, @PathVariable Long seasonId) {
        League league = leagues.findById(leagueId).orElseThrow(() -> ApiException.notFound("League"));
        Season season = seasons.findByIdAndLeagueId(seasonId, leagueId).orElseThrow(() -> ApiException.notFound("Season"));
        Map<Long, String> personNames = new HashMap<>();
        people.findAll().forEach(p -> personNames.put(p.getId(), p.getName()));
        Map<Long, String> heroNames = new HashMap<>();
        characters.findByGameIdOrderByNameAsc(league.getGameId()).forEach(c -> heroNames.put(c.getId(), c.getName()));

        StringBuilder csv = new StringBuilder("match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills,battle_id,created_at\n");
        List<Match> rows = matches.findBySeasonIdAndDeletedAtIsNullOrderByMatchNoAsc(season.getId());
        for (Match m : rows) {
            csv.append(m.getMatchNo()).append(',')
                    .append(cell(m.getRole())).append(',')
                    .append(cell(personNames.get(m.getPerson1Id()))).append(',')
                    .append(cell(heroNames.get(m.getCharacter1Id()))).append(',')
                    .append(cell(personNames.get(m.getPerson2Id()))).append(',')
                    .append(cell(heroNames.get(m.getCharacter2Id()))).append(',')
                    .append(cell(personNames.get(m.getWinnerId()))).append(',')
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
