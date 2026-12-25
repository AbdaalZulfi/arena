package com.abdaalrana.arena.games.mlbb.guide;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;

import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

/** The guide (owner 2026-12-24): hero skills and our catalogue in one read, with their icons, for signed-in users only. */
@Transactional // rolled back: the shared database keeps its heroes without skills
class GuideIntegrationTest extends IntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 4, 2};

    private long xavier() {
        seed.run();
        return characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getId();
    }

    private void skill(long hero, int slot, String name, String cooldown, String text, boolean icon) {
        Timestamp now = Timestamp.from(clock.instant());
        sql.sql("""
                insert into mlbb_hero_skills (character_id, slot, name, cooldown, description, icon_url, icon_source_url, icon_content_type,
                    icon_bytes, icon_fetched_at, updated_at)
                values (:h, :s, :n, :c, :d, :u, :u, :t, :b, :f, :at)""")
                .param("h", hero).param("s", slot).param("n", name).param("c", cooldown).param("d", text)
                .param("u", icon ? "https://img.test/s/" + slot + ".png" : null).param("t", icon ? "image/png" : null)
                .param("b", icon ? PNG : null).param("f", icon ? now : null).param("at", now).update();
    }

    @Test
    void guestsGetNothing() {
        long hero = xavier();
        skill(hero, 0, "Transcendence", "", "Skills grow stronger.", true);
        assertError(get("/v1/mlbb/guide", null), 401, "UNAUTHORIZED");
        assertError(get("/v1/mlbb/guide/skill-icons/" + hero + "/0", null), 401, "UNAUTHORIZED");
        assertError(get("/v1/mlbb/guide/icons/golden-staff", null), 401, "UNAUTHORIZED");
    }

    @Test
    void theCatalogueAndEveryHeroWithSkillsComeInOneRead() {
        String token = accessToken(createUser(UserRole.PLAYER));
        long hero = xavier();
        sql.sql("delete from mlbb_hero_skills").update();
        sql.sql("delete from mlbb_guide_icons").update();

        MvcTestResult empty = get("/v1/mlbb/guide", token);
        assertThat(empty).hasStatusOk();
        JsonNode guide = read(empty);
        assertThat(guide.get("heroes")).isEmpty(); // only heroes with skills are listed
        assertThat(guide.get("things")).hasSize(87);
        assertThat(guide.get("pairs")).hasSize(26);
        assertThat(empty.getResponse().getHeader("Cache-Control")).contains("private").contains("max-age=300");
        String etag = empty.getResponse().getHeader("ETag");
        assertThat(etag).isNotBlank();
        assertThat(mvc.get().uri("/v1/mlbb/guide").header("Authorization", "Bearer " + token).header("If-None-Match", etag).exchange()).hasStatus(304);

        JsonNode staff = null;
        JsonNode hunter = null;
        for (JsonNode t : guide.get("things")) {
            if ("golden-staff".equals(t.get("key").asString())) staff = t;
            if ("seasoned-hunter".equals(t.get("key").asString())) hunter = t;
        }
        assertThat(staff.get("name").asString()).isEqualTo("Golden Staff");
        assertThat(staff.get("kind").asString()).isEqualTo("ITEM");
        assertThat(staff.get("category").asString()).isEqualTo("Attack");
        assertThat(staff.get("price").asInt()).isEqualTo(2000);
        assertThat(staff.get("stats").get("ad").asInt()).isEqualTo(55);
        assertThat(staff.get("tags").get("hit").asString()).isNotBlank();
        assertThat(staff.get("iconAt") == null || staff.get("iconAt").isNull()).isTrue();
        assertThat(hunter.get("kind").asString()).isEqualTo("TALENT_2");
        assertThat(hunter.get("tags").get("dead").asString()).contains("1v1");
        assertThat(hunter.get("price") == null || hunter.get("price").isNull()).isTrue();
        JsonNode pair = guide.get("pairs").get(0);
        assertThat(Set.of(pair.get("a").asString(), pair.get("b").asString())).contains("golden-staff");
        assertThat(pair.get("good").asBoolean()).isTrue();

        // Skills and an item icon arrive: the hero is listed with them, and the read has a new version.
        skill(hero, 0, "Transcendence", "", "Skills grow stronger.", true);
        skill(hero, 1, "Infinite Extension", "CD: 6 Mana Cost: 60", "Fires a mystic bullet.", false);
        sql.sql("insert into mlbb_guide_icons (name, content_type, bytes, source_url, fetched_at) values ('golden-staff', 'image/png', :b, 'https://img.test/i.png', :at)")
                .param("b", PNG).param("at", Timestamp.from(clock.instant())).update();
        MvcTestResult full = mvc.get().uri("/v1/mlbb/guide").header("Authorization", "Bearer " + token).header("If-None-Match", etag).exchange();
        assertThat(full).hasStatusOk();
        assertThat(full.getResponse().getHeader("ETag")).isNotEqualTo(etag);
        guide = read(full);
        assertThat(guide.get("heroes")).hasSize(1);
        JsonNode listed = guide.get("heroes").get(0);
        assertThat(listed.get("heroId").asLong()).isEqualTo(hero);
        assertThat(listed.get("skills")).hasSize(2);
        assertThat(listed.get("skills").get(0).get("slot").asInt()).isZero();
        assertThat(listed.get("skills").get(0).get("name").asString()).isEqualTo("Transcendence");
        assertThat(listed.get("skills").get(0).get("cooldown").asString()).isEmpty();
        assertThat(listed.get("skills").get(0).get("iconAt").asString()).isNotBlank();
        assertThat(listed.get("skills").get(1).get("description").asString()).isEqualTo("Fires a mystic bullet.");
        assertThat(listed.get("skills").get(1).get("cooldown").asString()).isEqualTo("CD: 6 Mana Cost: 60");
        JsonNode noIcon = listed.get("skills").get(1).get("iconAt");
        assertThat(noIcon == null || noIcon.isNull()).isTrue();
        for (JsonNode t : guide.get("things")) {
            if ("golden-staff".equals(t.get("key").asString())) assertThat(t.get("iconAt").asString()).isNotBlank();
        }
    }

    @Test
    void iconsAreServedWithAVersionAndMissingOnesAreNotFound() {
        String token = accessToken(createUser(UserRole.PLAYER));
        long hero = xavier();
        sql.sql("delete from mlbb_hero_skills where character_id = :h").param("h", hero).update();
        sql.sql("delete from mlbb_guide_icons where name in ('golden-staff', 'oracle')").update();
        skill(hero, 0, "Transcendence", "", "Skills grow stronger.", true);
        skill(hero, 1, "Infinite Extension", "CD: 6", "Fires a mystic bullet.", false);
        sql.sql("insert into mlbb_guide_icons (name, content_type, bytes, source_url, fetched_at) values ('golden-staff', 'image/png', :b, 'https://img.test/i.png', :at)")
                .param("b", PNG).param("at", Timestamp.from(clock.instant())).update();

        for (String path : new String[] {"/v1/mlbb/guide/skill-icons/" + hero + "/0", "/v1/mlbb/guide/icons/golden-staff"}) {
            MvcTestResult ok = get(path, token);
            assertThat(ok).hasStatusOk();
            assertThat(ok.getResponse().getContentType()).isEqualTo("image/png");
            assertThat(ok.getResponse().getContentAsByteArray()).isEqualTo(PNG);
            assertThat(ok.getResponse().getHeader("Cache-Control")).contains("private");
            String etag = ok.getResponse().getHeader("ETag");
            assertThat(etag).isNotBlank();
            assertThat(mvc.get().uri(path).header("Authorization", "Bearer " + token).header("If-None-Match", etag).exchange()).hasStatus(304);
        }
        assertError(get("/v1/mlbb/guide/skill-icons/" + hero + "/1", token), 404, "NOT_FOUND"); // a skill without a picture
        assertError(get("/v1/mlbb/guide/skill-icons/" + hero + "/9", token), 404, "NOT_FOUND");
        assertError(get("/v1/mlbb/guide/skill-icons/999999/0", token), 404, "NOT_FOUND");
        assertError(get("/v1/mlbb/guide/icons/oracle", token), 404, "NOT_FOUND"); // in the catalogue, no picture stored
        assertError(get("/v1/mlbb/guide/icons/nonsense", token), 404, "NOT_FOUND");
    }

    @Test
    void onlyCatalogueKeysWithAnAddressAreConfigured() {
        Map<String, String> sources = GuideIcons.parse("golden-staff=https://pics.example/a/staff.png?x=1, nonsense=https://pics.example/x.png,oracle=,junk",
                Set.of("golden-staff", "oracle")::contains);
        assertThat(sources).containsExactly(Map.entry("golden-staff", "https://pics.example/a/staff.png?x=1"));
        assertThat(GuideIcons.parse(null, k -> true)).isEmpty();
        assertThat(GuideIcons.parse("", k -> true)).isEmpty();
    }

    @Test
    void aBrokenCatalogueSaysWhatIsWrong() {
        String thing = "{\"key\":\"oracle\",\"name\":\"Oracle\",\"kind\":\"ITEM\",\"category\":\"Defence\",\"price\":1860,\"text\":\"Heals are bigger.\",\"stats\":{\"hp\":850},\"tags\":{\"heal\":25}}";
        var ok = GuideCatalogue.read(json, ("{\"things\":[" + thing + "],\"pairs\":[]}").getBytes(StandardCharsets.UTF_8));
        assertThat(ok.things()).hasSize(1);
        assertThat(ok.things().get(0).tags().heal()).isEqualTo(25);
        assertThat(ok.things().get(0).tags().hit()).isNull();

        assertBad("not json", "isn't valid");
        assertBad("{\"things\":[],\"pairs\":[]}", "lists nothing");
        assertBad("{\"things\":[" + thing + "," + thing + "],\"pairs\":[]}", "there twice");
        assertBad("{\"things\":[" + thing.replace("\"kind\":\"ITEM\"", "\"kind\":\"SPELL\"") + "],\"pairs\":[]}", "isn't valid");
        assertBad("{\"things\":[" + thing.replace("\"price\":1860,", "") + "],\"pairs\":[]}", "no category or price");
        assertBad("{\"things\":[" + thing.replace("\"heal\":25", "\"heel\":25") + "],\"pairs\":[]}", "isn't valid"); // a misspelt tag
        assertBad("{\"things\":[" + thing.replace("\"key\":\"oracle\"", "\"key\":\"Oracle!\"") + "],\"pairs\":[]}", "hyphens");
        assertBad("{\"things\":[" + thing + "],\"pairs\":[{\"a\":\"oracle\",\"b\":\"ghost\",\"good\":true,\"why\":\"x\"}]}", "doesn't list");
    }

    private void assertBad(String file, String says) {
        assertThatThrownBy(() -> GuideCatalogue.read(json, file.getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining(says);
    }
}
