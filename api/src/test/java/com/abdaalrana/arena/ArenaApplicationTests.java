package com.abdaalrana.arena;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import com.abdaalrana.arena.support.IntegrationTest;

class ArenaApplicationTests extends IntegrationTest {

    @Test
    void healthIsUp() {
        assertThat(mvc.get().uri("/actuator/health"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.status")
                .isEqualTo("UP");
    }

    @Test
    void gameDefinitionsAndSeedDataShipOnTheClasspath() {
        assertThat(new ClassPathResource("games/mlbb.json").exists()).isTrue();
        assertThat(new ClassPathResource("seed/mlbb/heroes.csv").exists()).isTrue();
        assertThat(new ClassPathResource("seed/mlbb/matches.csv").exists()).isTrue();
    }

    @Test
    void gamesArePublicAndCarryTheDefinition() {
        assertThat(get("/v1/games", null))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[0].definition.id")
                .isEqualTo("mlbb");
        assertThat(get("/v1/games", null)).bodyJson().extractingPath("$[0].connectorEnabled").isEqualTo(false);
    }

    @Test
    void unknownRoutesUseTheErrorShape() {
        assertError(get("/v1/nope", createAdminToken()), 404, "NOT_FOUND");
    }

    private String createAdminToken() {
        return accessToken(createUser(com.abdaalrana.arena.users.UserRole.ADMIN));
    }
}
