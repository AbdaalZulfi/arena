package com.abdaalrana.arena.games.mlbb.seed;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Runs the seed when the "seed" profile is active (PLAN.md 6.5). After the bootstrap admin. */
@Component
@Profile("seed")
@Order(20)
public class SeedRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SeedRunner.class);

    private final SeedService seed;

    public SeedRunner(SeedService seed) {
        this.seed = seed;
    }

    @Override
    public void run(ApplicationArguments args) {
        SeedService.Report report = seed.run();
        log.info("Seed done: {} heroes, {} players created, league created: {}, {} matches imported.",
                report.charactersCreated(), report.playersCreated(), report.leagueCreated(), report.matchesImported());
    }
}
