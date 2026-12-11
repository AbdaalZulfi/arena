package com.abdaalrana.arena.common;

import java.time.Clock;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableConfigurationProperties(ArenaProperties.class)
@EnableScheduling
public class CommonConfig {

    /** Injected wherever "now" matters, so tests can control time (undo window, token expiry). */
    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }
}
