package com.abdaalrana.arena.reminders;

import java.time.ZoneId;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code arena.reminders.*}. enabled: the job runs every minute (tests turn it off and call the
 * service). zone: whose evening 8 PM is; every stored time stays UTC.
 */
@ConfigurationProperties("arena.reminders")
public record ReminderProperties(boolean enabled, ZoneId zone) {
}
