package com.abdaalrana.arena;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ClassPathResource;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ArenaApplicationTests {

    @Autowired
    private TestRestTemplate rest;

    @Test
    void healthIsUp() {
        String body = rest.getForObject("/actuator/health", String.class);
        assertThat(body).contains("\"status\":\"UP\"");
    }

    @Test
    void gameDefinitionsAndSeedDataShipOnTheClasspath() {
        assertThat(new ClassPathResource("games/mlbb.json").exists()).isTrue();
        assertThat(new ClassPathResource("seed/mlbb/heroes.csv").exists()).isTrue();
        assertThat(new ClassPathResource("seed/mlbb/matches.csv").exists()).isTrue();
    }
}
