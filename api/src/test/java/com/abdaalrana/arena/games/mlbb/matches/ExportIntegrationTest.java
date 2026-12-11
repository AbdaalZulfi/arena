package com.abdaalrana.arena.games.mlbb.matches;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import com.abdaalrana.arena.leagues.LeagueRepository;
import com.abdaalrana.arena.leagues.SeasonRepository;
import com.abdaalrana.arena.support.IntegrationTest;

class ExportIntegrationTest extends IntegrationTest {

    @Autowired
    private LeagueRepository leagues;

    @Autowired
    private SeasonRepository seasons;

    @Test
    void seasonOneExportsInTheSeedFormat() throws Exception {
        seed.run();
        Long leagueId = leagues.findByGameIdAndName("mlbb", "Seven Sins").orElseThrow().getId();
        Long seasonId = seasons.findByLeagueIdAndCurrentTrue(leagueId).orElseThrow().getId();

        MvcTestResult result = get("/v1/mlbb/leagues/" + leagueId + "/export/seasons/" + seasonId + ".csv", null);
        assertThat(result).hasStatusOk();
        assertThat(result.getResponse().getHeader("Content-Disposition")).contains("seven-sins-season-1.csv");
        String[] lines = result.getResponse().getContentAsString().split("\n");
        assertThat(lines).hasSize(47);
        assertThat(lines[0]).isEqualTo("match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills,battle_id,created_at");
        assertThat(lines[30]).startsWith("30,Tank,Abdaal,Terizla,Arsalan,Barats,Arsalan,0,0,,");
        assertThat(lines[45]).startsWith("45,Fighter,Abdaal,Minsitthar,Rauf,Julian,Abdaal,2,0,495691682190375505,");
    }

    @Test
    void cellsAreQuotedAndFormulasDefused() {
        assertThat(ExportController.cell("Popol and Kupa")).isEqualTo("Popol and Kupa");
        assertThat(ExportController.cell("a,b")).isEqualTo("\"a,b\"");
        assertThat(ExportController.cell("say \"hi\"")).isEqualTo("\"say \"\"hi\"\"\"");
        assertThat(ExportController.cell("=SUM(A1)")).isEqualTo("'=SUM(A1)");
        assertThat(ExportController.cell(null)).isEmpty();
    }
}
