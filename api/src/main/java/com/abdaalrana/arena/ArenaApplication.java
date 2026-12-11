package com.abdaalrana.arena;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ArenaApplication {

    public static void main(String[] args) {
        // Every timestamp is UTC (PLAN.md 4.3). Set before Spring starts so nothing sees the host zone.
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(ArenaApplication.class, args);
    }
}
