package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameRepository;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceSkill;
import com.abdaalrana.arena.games.mlbb.heroes.HeroSource.SourceTraits;
import com.abdaalrana.arena.support.IntegrationTest;

class HeroSyncTest extends IntegrationTest {

    @Autowired
    private GameRepository games;

    @Autowired
    private EventLog events;

    @Autowired
    private com.abdaalrana.arena.games.mlbb.MlbbModule module;

    @Autowired
    private HeroSkills skills;

    @Autowired
    private HeroTraits traits;

    @Autowired
    private HeroRelations relations;

    @Autowired
    private com.abdaalrana.arena.common.ArenaProperties props;

    @Test
    @Transactional // rolled back: the shared database keeps the seeded hero list
    void syncUpsertsByMoontonIdOrNameAndNeverDeletes() {
        seed.run();
        int before = characters.findByGameIdOrderByNameAsc("mlbb").size();
        HeroSource moonton = () -> List.of(
                new HeroSource.SourceHero("Yi Sun-Shin", "Assassin", null, "77", "https://img.test/77.png", null), // name differs in case
                new HeroSource.SourceHero("X Borg", "Fighter", null, "88", "https://img.test/88.png", null),        // punctuation differs
                new HeroSource.SourceHero("Brandnew", "Mage", "Support", "999", "https://img.test/999.png", null));
        HeroSync sync = new HeroSync(Optional.of(moonton), characters, games, events, clock, module, skills, traits, relations);

        HeroSyncResult result = sync.sync(null);

        assertThat(result.added()).isEqualTo(1);
        assertThat(result.updated()).isEqualTo(2);
        assertThat(characters.findByGameIdOrderByNameAsc("mlbb")).hasSize(before + 1);
        CharacterEntity yss = characters.findByGameIdAndName("mlbb", "Yi Sun-shin").orElseThrow();
        assertThat(yss.getExternalId()).isEqualTo("77");
        assertThat(yss.getRemoteImageUrl()).isEqualTo("https://img.test/77.png");
        assertThat(characters.findByGameIdAndName("mlbb", "X.Borg").orElseThrow().getExternalId()).isEqualTo("88");
        assertThat(characters.findByGameIdAndName("mlbb", "Brandnew").orElseThrow().getSecondaryRole()).isEqualTo("Support");
        assertThat(games.findById("mlbb").orElseThrow().getCharactersSyncedAt()).isEqualTo(result.syncedAt());

        // A second run matches by Moonton id: nothing new.
        assertThat(sync.sync(null).added()).isZero();
    }

    @Test
    @Transactional
    void rolesAlwaysLandOnTheGamesOwnRoles() {
        seed.run();
        String before = characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getPrimaryRole();
        HeroSource moonton = () -> List.of(
                new HeroSource.SourceHero("Esmeralda", "tank", "MAGE", "20", null, null),     // case differs: fixed
                new HeroSource.SourceHero("Julian", "Assassin", "Assassin", "21", null, null), // second = primary: dropped
                new HeroSource.SourceHero("Xavier", "Wizard", "Mage", "22", null, null),       // unknown primary: keeps ours
                new HeroSource.SourceHero("Vale", "Mage", "Jungler", "23", null, null),        // unknown second: dropped
                new HeroSource.SourceHero("Nobody", "Wizard", null, "24", null, null));        // new with unknown role: skipped
        HeroSync sync = new HeroSync(Optional.of(moonton), characters, games, events, clock, module, skills, traits, relations);

        HeroSyncResult result = sync.sync(null);

        CharacterEntity esme = characters.findByGameIdAndName("mlbb", "Esmeralda").orElseThrow();
        assertThat(esme.getPrimaryRole()).isEqualTo("Tank");
        assertThat(esme.getSecondaryRole()).isEqualTo("Mage");
        assertThat(characters.findByGameIdAndName("mlbb", "Julian").orElseThrow().getSecondaryRole()).isNull();
        assertThat(characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getPrimaryRole()).isEqualTo(before);
        assertThat(characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getSecondaryRole()).isEqualTo("Mage".equals(before) ? null : "Mage");
        assertThat(characters.findByGameIdAndName("mlbb", "Vale").orElseThrow().getSecondaryRole()).isNull();
        assertThat(characters.findByGameIdAndName("mlbb", "Nobody")).isEmpty();
        assertThat(result.added()).isZero();
    }

    private static HeroSource.SourceHero xavier(SourceSkill... list) {
        return new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null, List.of(list));
    }

    private List<HeroSkills.Skill> skillsOf(long heroId) {
        return skills.all().stream().filter(s -> s.heroId() == heroId).toList();
    }

    @Test
    @Transactional
    void skillsAreStoredWithTheHeroAndRewrittenOnlyWhenTheyChange() {
        seed.run();
        long xavier = characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getId();
        SourceSkill passive = new SourceSkill("Transcendence", "", "Skills grow stronger.", "https://img.test/s/p.png");
        SourceSkill first = new SourceSkill("Infinite Extension", "CD: 6 Mana Cost: 60", "Fires a mystic bullet.", "https://img.test/s/1.png");
        SourceSkill ult = new SourceSkill("Dawning Light", "CD: 40", "Fires a beam across the map.", null);
        List<HeroSource.SourceHero> list = new ArrayList<>(List.of(xavier(passive, first, ult),
                // A new hero gets its skills in the same run.
                new HeroSource.SourceHero("Brandnew", "Mage", null, "999", null, null, List.of(passive))));
        HeroSync sync = new HeroSync(Optional.of(() -> list), characters, games, events, clock, module, skills, traits, relations);

        sync.sync(null);

        assertThat(skillsOf(xavier)).extracting(HeroSkills.Skill::slot, HeroSkills.Skill::name, HeroSkills.Skill::cooldown, HeroSkills.Skill::description)
                .containsExactly(org.assertj.core.groups.Tuple.tuple(0, "Transcendence", "", "Skills grow stronger."),
                        org.assertj.core.groups.Tuple.tuple(1, "Infinite Extension", "CD: 6 Mana Cost: 60", "Fires a mystic bullet."),
                        org.assertj.core.groups.Tuple.tuple(2, "Dawning Light", "CD: 40", "Fires a beam across the map."));
        assertThat(skillsOf(characters.findByGameIdAndName("mlbb", "Brandnew").orElseThrow().getId())).hasSize(1);
        var stored = sql.sql("select updated_at from mlbb_hero_skills where character_id = :h and slot = 1").param("h", xavier).query(java.sql.Timestamp.class).single();

        // The same list again, later: nothing is rewritten.
        clock.advance(Duration.ofDays(7));
        sync.sync(null);
        assertThat(sql.sql("select updated_at from mlbb_hero_skills where character_id = :h and slot = 1").param("h", xavier).query(java.sql.Timestamp.class).single())
                .isEqualTo(stored);

        // A patch rewords one skill and drops the last: that row changes, the dropped one goes, the rest stay.
        list.set(0, xavier(passive, new SourceSkill("Infinite Extension", "CD: 5 Mana Cost: 60", "Fires a faster bullet.", "https://img.test/s/1.png")));
        sync.sync(null);
        assertThat(skillsOf(xavier)).extracting(HeroSkills.Skill::cooldown, HeroSkills.Skill::description)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("", "Skills grow stronger."),
                        org.assertj.core.groups.Tuple.tuple("CD: 5 Mana Cost: 60", "Fires a faster bullet."));
        assertThat(sql.sql("select updated_at from mlbb_hero_skills where character_id = :h and slot = 1").param("h", xavier).query(java.sql.Timestamp.class).single())
                .isAfter(stored);
        assertThat(sql.sql("select updated_at from mlbb_hero_skills where character_id = :h and slot = 0").param("h", xavier).query(java.sql.Timestamp.class).single())
                .isEqualTo(stored);

        // A list that carries no skills for the hero changes nothing.
        list.set(0, xavier());
        sync.sync(null);
        assertThat(skillsOf(xavier)).hasSize(2);
    }

    @Test
    @Transactional
    void traitsAreStoredWithTheHeroAndRewrittenOnlyWhenTheyChange() {
        seed.run();
        long xavier = characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getId();
        sql.sql("delete from mlbb_hero_traits").update();
        assertThat(traits.missing()).isTrue(); // heroes, and no traits yet: a refresh has work
        String none = traits.version();
        List<HeroSource.SourceHero> list = new ArrayList<>(List.of(
                new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null, List.of(), new SourceTraits(List.of("Sniper", "Wall breaker"), 30, 80, null, 55)),
                // A new hero gets its traits in the same run; one the list says nothing about gets no row.
                new HeroSource.SourceHero("Brandnew", "Mage", null, "999", null, null, List.of(), new SourceTraits(List.of(), 90, null, null, null)),
                new HeroSource.SourceHero("Vale", "Mage", null, "23", null, null)));
        HeroSync sync = new HeroSync(Optional.of(() -> list), characters, games, events, clock, module, skills, traits, relations);

        sync.sync(null);

        assertThat(traits.missing()).isFalse();
        assertThat(traits.all().get(xavier)).isEqualTo(new HeroTraits.Traits(List.of("Sniper", "Wall breaker"), 30, 80, null, 55));
        long brandnew = characters.findByGameIdAndName("mlbb", "Brandnew").orElseThrow().getId();
        assertThat(traits.all().get(brandnew)).isEqualTo(new HeroTraits.Traits(List.of(), 90, null, null, null));
        assertThat(traits.all()).doesNotContainKey(characters.findByGameIdAndName("mlbb", "Vale").orElseThrow().getId());
        String first = traits.version();
        assertThat(first).isNotEqualTo(none);
        var stored = sql.sql("select updated_at from mlbb_hero_traits where character_id = :h").param("h", xavier).query(java.sql.Timestamp.class).single();
        var other = sql.sql("select updated_at from mlbb_hero_traits where character_id = :h").param("h", brandnew).query(java.sql.Timestamp.class).single();

        // The same list again, later: nothing is rewritten, and the guide's version stays.
        clock.advance(Duration.ofDays(7));
        sync.sync(null);
        assertThat(sql.sql("select updated_at from mlbb_hero_traits where character_id = :h").param("h", xavier).query(java.sql.Timestamp.class).single())
                .isEqualTo(stored);
        assertThat(traits.version()).isEqualTo(first);

        // A patch changes one rating: that hero's row is rewritten, the other's stays.
        list.set(0, new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null, List.of(), new SourceTraits(List.of("Sniper", "Wall breaker"), 40, 80, null, 55)));
        sync.sync(null);
        assertThat(traits.all().get(xavier).durability()).isEqualTo(40);
        assertThat(sql.sql("select updated_at from mlbb_hero_traits where character_id = :h").param("h", xavier).query(java.sql.Timestamp.class).single())
                .isAfter(stored);
        assertThat(sql.sql("select updated_at from mlbb_hero_traits where character_id = :h").param("h", brandnew).query(java.sql.Timestamp.class).single())
                .isEqualTo(other);
        assertThat(traits.version()).isNotEqualTo(first);

        // A list that carries no traits for the hero changes nothing.
        list.set(0, new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null));
        sync.sync(null);
        assertThat(traits.all().get(xavier).specialities()).containsExactly("Sniper", "Wall breaker");
    }

    @Test
    @Transactional
    void skillIconsAreDownloadedOnceAndAgainOnlyWhenTheAddressChanges() {
        seed.run();
        long xavier = characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getId();
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 9};
        List<String> asked = new ArrayList<>();
        PortraitDownloader fake = url -> {
            asked.add(url);
            return url.contains("broken") ? Optional.empty() : Optional.of(new PortraitDownloader.Image("image/png", png));
        };
        HeroSkills store = new HeroSkills(sql, Optional.of(fake), clock, props);
        // Two skills share one picture, one has a broken address, one has none.
        store.store(xavier, List.of(new SourceSkill("A", "", "a", "https://img.test/s/shared.png"), new SourceSkill("B", "", "b", "https://img.test/s/shared.png"),
                new SourceSkill("C", "", "c", "https://img.test/s/broken.png"), new SourceSkill("D", "", "d", null)));
        assertThat(store.needsRefresh()).isTrue();

        assertThat(store.refreshIcons()).isEqualTo(2);
        assertThat(asked).containsExactly("https://img.test/s/shared.png", "https://img.test/s/broken.png"); // the shared one once; the broken one didn't stop the rest
        assertThat(store.findIcon(xavier, 0).orElseThrow().bytes()).isEqualTo(png);
        assertThat(store.findIcon(xavier, 1)).isPresent();
        assertThat(store.findIcon(xavier, 2)).isEmpty();
        assertThat(store.findIcon(xavier, 3)).isEmpty();
        assertThat(skillsOf(xavier)).extracting(s -> s.iconAt() != null).containsExactly(true, true, false, false);

        // Nothing changed: only the one that failed is tried again.
        asked.clear();
        store.refreshIcons();
        assertThat(asked).containsExactly("https://img.test/s/broken.png");

        // A new address is fetched; while it fails the old picture stays.
        store.store(xavier, List.of(new SourceSkill("A", "", "a", "https://img.test/s/broken-new.png"), new SourceSkill("B", "", "b", "https://img.test/s/b2.png"),
                new SourceSkill("C", "", "c", "https://img.test/s/broken.png"), new SourceSkill("D", "", "d", null)));
        asked.clear();
        assertThat(store.refreshIcons()).isEqualTo(1);
        assertThat(asked).contains("https://img.test/s/broken-new.png", "https://img.test/s/b2.png");
        assertThat(store.findIcon(xavier, 0)).isPresent();
        assertThat(sql.sql("select icon_source_url from mlbb_hero_skills where character_id = :h and slot = 1").param("h", xavier).query(String.class).single())
                .isEqualTo("https://img.test/s/b2.png");

        // Without a downloader nothing is fetched.
        assertThat(new HeroSkills(sql, Optional.empty(), clock, props).refreshIcons()).isZero();
    }

    @Test
    @Transactional
    void whoAHeroCountersIsStoredWithTheHeroAndReadAsOurHeroes() {
        seed.run();
        long xavier = characters.findByGameIdAndName("mlbb", "Xavier").orElseThrow().getId();
        sql.sql("delete from mlbb_hero_relations").update();
        assertThat(relations.missing()).isTrue();
        var strong = new HeroSource.SourceRelation(HeroSource.RelationKind.STRONG, "Good against slow heroes.", List.of("23", "999", "404"));
        var weak = new HeroSource.SourceRelation(HeroSource.RelationKind.WEAK, "Dies to divers.", List.of("999"));
        List<HeroSource.SourceHero> list = new ArrayList<>(List.of(
                new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null, List.of(), SourceTraits.NONE, List.of(strong, weak)),
                new HeroSource.SourceHero("Vale", "Mage", null, "23", null, null),
                new HeroSource.SourceHero("Brandnew", "Mage", null, "999", null, null)));
        HeroSync sync = new HeroSync(Optional.of(() -> list), characters, games, events, clock, module, skills, traits, relations);

        sync.sync(null);

        long vale = characters.findByGameIdAndName("mlbb", "Vale").orElseThrow().getId();
        long brandnew = characters.findByGameIdAndName("mlbb", "Brandnew").orElseThrow().getId();
        assertThat(relations.missing()).isFalse();
        // The game's ids become ours, in its order; a hero we don't have (404) is left out.
        assertThat(relations.all().get(xavier)).containsExactly(
                new HeroRelations.Relation(HeroSource.RelationKind.STRONG, "Good against slow heroes.", List.of(vale, brandnew)),
                new HeroRelations.Relation(HeroSource.RelationKind.WEAK, "Dies to divers.", List.of(brandnew)));
        assertThat(relations.all()).doesNotContainKey(vale);
        String first = relations.version();

        // The same list again, later: nothing is rewritten. A list that says nothing about the hero keeps what it had.
        clock.advance(Duration.ofDays(7));
        list.set(0, new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null));
        sync.sync(null);
        assertThat(relations.version()).isEqualTo(first);
        assertThat(relations.all().get(xavier)).hasSize(2);

        // A patch rewrites one sentence: only that row moves.
        list.set(0, new HeroSource.SourceHero("Xavier", "Mage", null, "115", null, null, List.of(), SourceTraits.NONE,
                List.of(strong, new HeroSource.SourceRelation(HeroSource.RelationKind.WEAK, "Dies to assassins.", List.of("999")))));
        sync.sync(null);
        assertThat(relations.all().get(xavier).get(1).text()).isEqualTo("Dies to assassins.");
        assertThat(relations.version()).isNotEqualTo(first);
    }
}
