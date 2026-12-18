package com.abdaalrana.arena.games.mlbb.cards;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.support.IntegrationTest;

/** The battle spells' icons (owner 2026-12-18): kept in our database, served to signed-in users only. */
class SpellIconsIntegrationTest extends IntegrationTest {

    @Test
    void onlyKnownSpellsWithAnAddressAreConfigured() {
        Map<String, String> sources = SpellIcons.parse("Flicker=https://pics.example/a/Flicker.png, Fireball=https://pics.example/x.png,Execute=,nonsense");
        assertThat(sources).containsExactly(Map.entry("Flicker", "https://pics.example/a/Flicker.png"));
        assertThat(SpellIcons.parse(null)).isEmpty();
        assertThat(SpellIcons.parse("")).isEmpty();
    }

    @Test
    void anIconIsServedToSignedInUsersOnly() {
        League league = newLeague();
        sql.sql("delete from mlbb_spell_icons where name = 'Petrify'").update();
        sql.sql("insert into mlbb_spell_icons (name, content_type, bytes, source_url, fetched_at) values ('Petrify', 'image/png', :b, 'https://pics.example/p.png', :at)")
                .param("b", new byte[] {(byte) 0x89, 'P', 'N', 'G'}).param("at", Timestamp.from(clock.instant())).update();

        assertThat(get("/v1/mlbb/spell-icons/Petrify", null)).hasStatus(401);
        var ok = get("/v1/mlbb/spell-icons/Petrify", league.a().token());
        assertThat(ok).hasStatusOk();
        assertThat(ok.getResponse().getContentType()).isEqualTo("image/png");
        assertThat(ok.getResponse().getContentAsByteArray()).hasSize(4);
        assertThat(get("/v1/mlbb/spell-icons/Fireball", league.a().token())).hasStatus(404);
        sql.sql("delete from mlbb_spell_icons where name = 'Petrify'").update();
    }
}
