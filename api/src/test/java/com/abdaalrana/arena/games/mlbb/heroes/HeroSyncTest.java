package com.abdaalrana.arena.games.mlbb.heroes;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameRepository;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;
import com.abdaalrana.arena.support.IntegrationTest;
import com.abdaalrana.arena.users.UserRole;

class HeroSyncTest extends IntegrationTest {

    @Autowired
    private GameRepository games;

    @Autowired
    private EventLog events;

    @Autowired
    private com.abdaalrana.arena.games.mlbb.MlbbModule module;

    @Test
    void syncNowWithoutTheConnectorSaysSo() {
        String admin = accessToken(createUser(UserRole.ADMIN));
        assertError(postJson("/v1/mlbb/heroes/sync", Map.of(), admin), 409, "CONNECTOR_OFF"); // no MLBB_HERO_LIST_URL in tests
        assertError(postJson("/v1/mlbb/heroes/sync", Map.of(), accessToken(createUser(UserRole.PLAYER))), 403, "FORBIDDEN");
    }

    @Test
    @Transactional // rolled back: the shared database keeps the seeded hero list
    void syncUpsertsByMoontonIdOrNameAndNeverDeletes() {
        seed.run();
        int before = characters.findByGameIdOrderByNameAsc("mlbb").size();
        HeroSource moonton = () -> List.of(
                new HeroSource.SourceHero("Yi Sun-Shin", "Assassin", null, "77", "https://img.test/77.png"), // name differs in case
                new HeroSource.SourceHero("X Borg", "Fighter", null, "88", "https://img.test/88.png"),        // punctuation differs
                new HeroSource.SourceHero("Brandnew", "Mage", "Support", "999", "https://img.test/999.png"));
        HeroSync sync = new HeroSync(Optional.of(moonton), characters, games, events, clock, module);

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
                new HeroSource.SourceHero("Esmeralda", "tank", "MAGE", "20", null),     // case differs: fixed
                new HeroSource.SourceHero("Julian", "Assassin", "Assassin", "21", null), // second = primary: dropped
                new HeroSource.SourceHero("Xavier", "Wizard", "Mage", "22", null),       // unknown primary: keeps ours
                new HeroSource.SourceHero("Vale", "Mage", "Jungler", "23", null),        // unknown second: dropped
                new HeroSource.SourceHero("Nobody", "Wizard", null, "24", null));        // new with unknown role: skipped
        HeroSync sync = new HeroSync(Optional.of(moonton), characters, games, events, clock, module);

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
}
