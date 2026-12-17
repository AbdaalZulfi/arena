package com.abdaalrana.arena.games.mlbb.connector;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.Hero;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.HeroData;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.Rec;
import com.abdaalrana.arena.games.mlbb.connector.MlbbHeroSource.RecData;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceHero;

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
}
