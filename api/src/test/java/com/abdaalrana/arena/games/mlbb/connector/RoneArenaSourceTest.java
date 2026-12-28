package com.abdaalrana.arena.games.mlbb.connector;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.Kind;
import com.abdaalrana.arena.games.mlbb.guide.GameTextSource.SourceText;

/** How the Rone Arena API's records become ours: markup out, stat lines apart, unfilled lines dropped. */
class RoneArenaSourceTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static JsonNode node(String json) {
        return JSON.readTree(json);
    }

    @Test
    void anItemKeepsItsStatLinesAndItsTextWithoutMarkup() {
        SourceText item = RoneArenaSource.item(node("""
                {"equipid": 3013, "equipname": " Tide Spear ", "equiptips": "+80 Extra Physical Attack<br>+20% Extra Attack Speed<br>",
                 "equipskilldesc": "\\nLifebane: Cuts <font color=\\"62f8fe\\">Shield</font> and HP Regen to 60% for 3s.\\nPunish: 8% more damage.\\n: ",
                 "equiptypename": "Attack"}"""));
        assertThat(item.kind()).isEqualTo(Kind.ITEM);
        assertThat(item.id()).isEqualTo(3013);
        assertThat(item.name()).isEqualTo("Tide Spear");
        assertThat(item.stats()).containsExactly("+80 Extra Physical Attack", "+20% Extra Attack Speed");
        assertThat(item.text()).isEqualTo("Lifebane: Cuts Shield and HP Regen to 60% for 3s.\nPunish: 8% more damage.");
    }

    @Test
    void aRecordWithoutAnIdOrANameIsLeftOut() {
        assertThat(RoneArenaSource.item(node("{\"equipname\": \"Nameless\"}"))).isNull();
        assertThat(RoneArenaSource.item(node("{\"equipid\": 7, \"equipname\": \"  \"}"))).isNull();
        assertThat(RoneArenaSource.spell(node("{\"skillname\": \"Ward\"}"))).isNull();
    }

    @Test
    void spellsAndTalentsAreReadFromTheirOwnFields() {
        SourceText spell = RoneArenaSource.spell(node("{\"skillid\": 20060, \"skillname\": \"Ward\", \"skilldesc\": \"Gain a <font color=\\\"62f8fe\\\">shield</font> for 5s.\"}"));
        assertThat(spell).isEqualTo(new SourceText(Kind.SPELL, 20060, "Ward", java.util.List.of(), "Gain a shield for 5s."));
        SourceText talent = RoneArenaSource.talent(node("{\"skillid\": 61010, \"skillname\": \"Smith\", \"skilldesc\": \"Attack from items is 5% bigger.\"}"));
        assertThat(talent.kind()).isEqualTo(Kind.TALENT);
        assertThat(talent.text()).isEqualTo("Attack from items is 5% bigger.");
    }

    @Test
    void anEmblemSetIsItsNameAndItsStatLines() {
        SourceText emblem = RoneArenaSource.emblem(node("""
                {"emblem_id": 20003, "emblem_title": "Tank",
                 "emblem_detail": {"data": {"emblemattr": {"emblemattr": "+500 Extra Max HP\\n+10 Extra Physical Defense\\n"}}}}"""));
        assertThat(emblem).isEqualTo(new SourceText(Kind.EMBLEM, 20003, "Tank", java.util.List.of("+500 Extra Max HP", "+10 Extra Physical Defense"), ""));
        assertThat(RoneArenaSource.emblem(node("{\"emblem_title\": \"Tank\"}"))).isNull();
    }

    @Test
    void aHerosNumbersComeFromItsRankedRowAndItsCountersRecord() {
        JsonNode ranked = node("""
                {"main_heroid": 111, "main_hero_win_rate": 0.534458,
                 "sub_hero": [{"heroid": 76, "increase_win_rate": 0.043224}]}""");
        JsonNode both = node("""
                {"sub_hero": [{"heroid": 76, "increase_win_rate": 0.043224}, {"heroid": 4, "increase_win_rate": 0.038627}, {"heroid": 0, "increase_win_rate": 0.01}],
                 "sub_hero_last": [{"heroid": 20, "increase_win_rate": -0.054011}, {"heroid": 105, "increase_win_rate": 0.02}]}""");
        var stats = RoneArenaSource.stats(ranked, both);
        assertThat(stats.externalId()).isEqualTo("111");
        assertThat(stats.winRate()).isEqualTo(0.534458);
        assertThat(stats.counteredBy()).extracting(c -> c.heroId()).containsExactly("76", "4");
        // Who the hero beats comes with a falling number; it is kept as how far the rate moves.
        assertThat(stats.strongAgainst()).hasSize(1);
        assertThat(stats.strongAgainst().get(0).heroId()).isEqualTo("20");
        assertThat(stats.strongAgainst().get(0).edge()).isEqualTo(0.054011);
        // Without its own record, the ranked row's list still says who beats it.
        assertThat(RoneArenaSource.stats(ranked, node("{}")).counteredBy()).hasSize(1);
        assertThat(RoneArenaSource.stats(ranked, node("{}")).strongAgainst()).isEmpty();
    }

    @Test
    void emptyLabelLinesGoButARealLineEndingInAColonStays() {
        assertThat(RoneArenaSource.text("\nPassive - Favor: \n: \nMysticism: A kill restores 4% Mana.")).isEqualTo("Mysticism: A kill restores 4% Mana.");
        assertThat(RoneArenaSource.text("When all of these are true, the following applies:\nIt works.")).contains("applies:");
    }
}
