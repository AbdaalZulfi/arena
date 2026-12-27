package com.abdaalrana.arena.games.mlbb.connector;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.Hero;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.HeroData;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.Rec;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.RecData;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceHero;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceSkill;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceTraits;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Mapping Moonton's hero records, and the portrait host guard. No network. */
class MlbbHeroSourceTest {

    private static Rec rec(Integer id, String name, List<String> roles, String head, String heroHead) {
        return new Rec(new RecData(head, null, new Hero(new HeroData(id, name, heroHead, roles))));
    }

    @Test
    void mapsIdNameFirstRoleAndTheFaceCrop() {
        SourceHero h = MlbbHeroSource.map(rec(15, " Eudora ", List.of("Mage", ""), "https://cdn.test/face.jpg", "https://cdn.test/h.png"));
        assertThat(h).isEqualTo(new SourceHero("Eudora", "Mage", null, "15", "https://cdn.test/face.jpg", null));
        // The 500 px painting (head_big) comes along when the record has one.
        SourceHero big = MlbbHeroSource.map(new Rec(new RecData("https://cdn.test/face.jpg", "https://cdn.test/big.jpg",
                new Hero(new HeroData(15, "Eudora", null, List.of("Mage"))))));
        assertThat(big.artUrl()).isEqualTo("https://cdn.test/big.jpg");
        // Two roles: the first is primary, the second kept (Esmeralda: Tank, then Mage).
        SourceHero two = MlbbHeroSource.map(rec(20, "Esmeralda", List.of("Tank", "Mage"), "https://cdn.test/e.jpg", null));
        assertThat(two.primaryRole()).isEqualTo("Tank");
        assertThat(two.secondaryRole()).isEqualTo("Mage");
        // Falls back to the hero's own head image when the record has none.
        assertThat(MlbbHeroSource.map(rec(15, "Eudora", List.of("Mage"), "", "https://cdn.test/h.png")).portraitUrl())
                .isEqualTo("https://cdn.test/h.png");
    }

    private static JsonNode json(String text) {
        return JsonMapper.builder().build().readTree(text);
    }

    @Test
    void skillsComeWithTheHeroAsPlainTextInTheGamesOrder() {
        // Two forms (a hero that changes shape lists each form's skills): flattened, in order. The second form
        // repeats a skill of the first (taken once) and has its own wording of another (kept).
        JsonNode forms = json("""
                [{"skilllist": [
                    {"skillname": " Moon Blessing ", "skillcd&cost": "", "skillicon": "https://cdn.test/s/1.png",
                     "skilldesc": "Gains 5% Attack Speed.\\n\\nDeals 25<font color=\\\"fba51f\\\"> (+0.2 Total Physical Attack)</font> <font color=\\\"fb1f1f\\\">Physical Damage</font>."},
                    {"skillname": "Moon Arrow", "skillcd&cost": "CD: 11   Mana Cost: 60", "skillicon": "",
                     "skilldesc": "Shoots 2 extra arrows.", "skillvideo": "", "skilltag": []}]},
                 {"skilllist": [
                    {"skillname": "Moon Arrow", "skillcd&cost": "CD: 11   Mana Cost: 60", "skilldesc": "Shoots 2 extra arrows.", "skillicon": ""},
                    {"skillname": "Moon Arrow", "skillcd&cost": "CD: 9", "skilldesc": "Shoots 4 extra arrows.", "skillicon": ""},
                    {"skillname": "Second Form", "skillcd&cost": "CD: 5", "skilldesc": "Leaps.", "skillicon": "https://cdn.test/s/3.png"},
                    {"skillname": "", "skilldesc": "No name: skipped."},
                    {"skillname": "No text", "skilldesc": " "}]}]""");
        SourceHero h = MlbbHeroSource.map(new Rec(new RecData("https://cdn.test/face.jpg", null,
                new Hero(new HeroData(1, "Miya", null, List.of("Marksman"), forms)))));

        assertThat(h.skills()).containsExactly(
                new SourceSkill("Moon Blessing", "", "Gains 5% Attack Speed. Deals 25 (+0.2 Total Physical Attack) Physical Damage.", "https://cdn.test/s/1.png"),
                new SourceSkill("Moon Arrow", "CD: 11 Mana Cost: 60", "Shoots 2 extra arrows.", null),
                new SourceSkill("Moon Arrow", "CD: 9", "Shoots 4 extra arrows.", null),
                new SourceSkill("Second Form", "CD: 5", "Leaps.", "https://cdn.test/s/3.png"));
    }

    @Test
    void aHeroWithoutSkillsOrWithAnOddListIsStillAHero() {
        assertThat(MlbbHeroSource.map(rec(15, "Eudora", List.of("Mage"), null, null)).skills()).isEmpty();
        for (String odd : List.of("null", "\"\"", "{}", "[1, \"x\", null, {}, {\"skilllist\": \"\"}, {\"skilllist\": [null, 3, {\"skillname\": 7}]}]")) {
            SourceHero h = MlbbHeroSource.map(new Rec(new RecData(null, null, new Hero(new HeroData(15, "Eudora", null, List.of("Mage"), json(odd))))));
            assertThat(h.name()).isEqualTo("Eudora");
            assertThat(h.skills()).isEmpty();
        }
        // Never more than the cap, however long the list.
        StringBuilder many = new StringBuilder("[{\"skilllist\": [");
        for (int i = 0; i < 20; i++) many.append(i == 0 ? "" : ",").append("{\"skillname\": \"S").append(i).append("\", \"skilldesc\": \"d\"}");
        assertThat(MlbbHeroSource.skills(json(many.append("]}]").toString()))).hasSize(HeroSource.MAX_SKILLS);
    }

    @Test
    void traitsComeWithTheHeroWordsInOrderAndRatingsOutOfAHundred() {
        SourceTraits t = MlbbHeroSource.traits(json("[\" Leaper \", \"\", \"Brawler\", \"Leaper\", \"<b>Wall, breaker</b>\"]"), json("[\"60\", 45, \" 100 \", \"0\"]"));
        // Trimmed, blanks and repeats dropped, markup and commas out (they are stored comma-separated).
        assertThat(t.specialities()).containsExactly("Leaper", "Brawler", "Wall breaker");
        assertThat(t).extracting(SourceTraits::durability, SourceTraits::offense, SourceTraits::abilityEffects, SourceTraits::difficulty)
                .containsExactly(60, 45, 100, 0);
        assertThat(t.isEmpty()).isFalse();

        // On the hero, next to its skills.
        SourceHero h = MlbbHeroSource.map(new Rec(new RecData(null, null,
                new Hero(new HeroData(1, "Miya", null, List.of("Marksman"), null, json("[\"Sniper\"]"), json("[\"10\"]"))))));
        assertThat(h.traits()).isEqualTo(new SourceTraits(List.of("Sniper"), 10, null, null, null));
    }

    @Test
    void oddTraitsAreLeftOutAndNeverFailTheHero() {
        assertThat(MlbbHeroSource.map(rec(15, "Eudora", List.of("Mage"), null, null)).traits()).isEqualTo(SourceTraits.NONE);
        assertThat(SourceTraits.NONE.isEmpty()).isTrue();
        for (String odd : List.of("null", "\"\"", "{}", "7", "[null, 3, {}, [], true, \"  \"]")) {
            SourceTraits t = MlbbHeroSource.traits(json(odd), json(odd));
            assertThat(t.specialities()).isEmpty();
            assertThat(t.durability()).isNull();
            assertThat(t.difficulty()).isNull();
        }
        assertThat(MlbbHeroSource.traits(null, null)).isEqualTo(SourceTraits.NONE);
        // Not a whole number from 0 to 100: left out, the others kept.
        SourceTraits ratings = MlbbHeroSource.traits(null, json("[\"101\", \"-5\", \"6.5\", \"ten\", \"70\"]"));
        assertThat(ratings).isEqualTo(new SourceTraits(List.of(), null, null, null, null));
        assertThat(MlbbHeroSource.traits(null, json("[250, 4.5, -1, 33]")).difficulty()).isEqualTo(33);
        assertThat(MlbbHeroSource.traits(null, json("[250, 4.5, -1, 33]")).durability()).isNull();
        // Never more words than the cap, never a longer word than the cap.
        StringBuilder many = new StringBuilder("[");
        for (int i = 0; i < 12; i++) many.append(i == 0 ? "" : ",").append("\"W").append(i).append("\"");
        assertThat(MlbbHeroSource.traits(json(many.append("]").toString()), null).specialities()).hasSize(HeroSource.MAX_SPECIALITIES);
        assertThat(MlbbHeroSource.traits(json("[\"" + "x".repeat(90) + "\"]"), null).specialities().get(0)).hasSize(HeroSource.MAX_SPECIALITY_LENGTH);
    }

    @Test
    void aWholePageIsReadWithItsSkills() {
        // The record as the list sends it, read the way the HTTP client reads it.
        MlbbHeroSource.Page page = JsonMapper.builder().build().readValue("""
                {"code": 0, "data": {"total": 1, "records": [{"data": {"head": "https://cdn.test/f.jpg", "head_big": "https://cdn.test/b.jpg",
                  "hero": {"data": {"heroid": 1, "name": "Miya", "sortlabel": ["Marksman", ""], "difficulty": "10",
                    "speciality": ["Sniper", ""], "abilityshow": ["10", "80", "35", "20"],
                    "heroskilllist": [{"skilllist": [{"skillname": "Moon Blessing", "skillcd&cost": "", "skilldesc": "Text.", "skillicon": "https://cdn.test/s/1.png"}]}]}}}}]}}""",
                MlbbHeroSource.Page.class);
        SourceHero h = MlbbHeroSource.map(page.data().records().get(0));
        assertThat(h.artUrl()).isEqualTo("https://cdn.test/b.jpg");
        assertThat(h.skills()).containsExactly(new SourceSkill("Moon Blessing", "", "Text.", "https://cdn.test/s/1.png"));
        assertThat(h.traits()).isEqualTo(new SourceTraits(List.of("Sniper"), 10, 80, 35, 20));
    }

    @Test
    void skipsRecordsMissingWhatWeNeed() {
        assertThat(MlbbHeroSource.map(rec(null, "Eudora", List.of("Mage"), null, null))).isNull();
        assertThat(MlbbHeroSource.map(rec(15, " ", List.of("Mage"), null, null))).isNull();
        assertThat(MlbbHeroSource.map(rec(15, "Eudora", List.of("", ""), null, null))).isNull();
        assertThat(MlbbHeroSource.map(null)).isNull();
    }

    @Test
    void portraitsOnlyFromAllowedHttpsHosts() {
        Set<String> hosts = Set.of("cdn.test");
        assertThat(HttpPortraitDownloader.allowed("https://cdn.test/a.png", hosts)).isTrue();
        assertThat(HttpPortraitDownloader.allowed("https://CDN.test/a.png", hosts)).isTrue();
        assertThat(HttpPortraitDownloader.allowed("http://cdn.test/a.png", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed("https://evil.test/a.png", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed("https://cdn.test.evil.test/a.png", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed("https://user@cdn.test/a.png", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed("https://cdn.test:8443/a.png", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed("https://169.254.169.254/latest", hosts)).isFalse();
        assertThat(HttpPortraitDownloader.allowed(null, hosts)).isFalse();
    }

    @Test
    void whoAHeroIsStrongAndWeakAgainstIsReadWithItsSentenceAndWithoutThePadding() throws Exception {
        tools.jackson.databind.JsonNode relation = tools.jackson.databind.json.JsonMapper.builder().build().readTree("""
                {"assist": {"desc": "Teams up with others.", "target_hero_id": [5, 6]},
                 "strong": {"desc": "Works well against <font color='62f8fe'>short</font> ranges.", "target_hero_id": [117, 11, 0, 11]},
                 "weak": {"desc": "", "target_hero_id": [3, "x", 109]}}""");
        java.util.List<com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceRelation> lists = MlbbHeroSource.relations(relation);
        assertThat(lists).hasSize(2); // who it teams up with is not read
        assertThat(lists.get(0).kind()).isEqualTo(com.abdaalrana.arena.games.mlbb.heroes.HeroSource.RelationKind.STRONG);
        assertThat(lists.get(0).text()).isEqualTo("Works well against short ranges.");
        assertThat(lists.get(0).targetIds()).containsExactly("117", "11");
        assertThat(lists.get(1).text()).isEmpty();
        assertThat(lists.get(1).targetIds()).containsExactly("3", "109");
        assertThat(MlbbHeroSource.relations(null)).isEmpty();
        assertThat(MlbbHeroSource.relations(tools.jackson.databind.json.JsonMapper.builder().build().readTree("{\"strong\": {\"desc\": \"\", \"target_hero_id\": [0]}}"))).isEmpty();
    }
}
