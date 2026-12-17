package com.abdaalrana.arena.common;

import java.security.SecureRandom;
import java.time.Clock;
import java.util.random.RandomGenerator;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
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

    /** The job dashboard shows who gets which push, so it never opens without a password. */
    @Bean
    static BeanFactoryPostProcessor dashboardNeedsPassword(Environment env) {
        return factory -> {
            if (env.getProperty("jobrunr.dashboard.enabled", Boolean.class, false)
                    && env.getProperty("jobrunr.dashboard.password", "").isBlank()) {
                throw new IllegalStateException("Set JOBS_DASHBOARD_PASSWORD, or turn JOBS_DASHBOARD off.");
            }
        };
    }

    /** Draws the server makes (a tournament's title); tests swap in a scripted one. */
    @Bean
    public RandomGenerator random() {
        return new SecureRandom();
    }
}
