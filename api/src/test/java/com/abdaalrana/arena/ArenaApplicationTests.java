package com.abdaalrana.arena;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest
@AutoConfigureMockMvc
class ArenaApplicationTests {

    @Autowired
    private MockMvcTester mvc;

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
}
