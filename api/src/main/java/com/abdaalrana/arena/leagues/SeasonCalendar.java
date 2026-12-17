package com.abdaalrana.arena.leagues;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * A season is one calendar month in the league's time zone (user decision 2026-12-17, PLAN.md 3.6): it
 * ends at midnight starting the 1st. One that starts with less than {@link #SHORTEST} to go runs to the
 * end of the next month instead, so none is only a few days long.
 */
public final class SeasonCalendar {

    static final Duration SHORTEST = Duration.ofDays(15);

    private SeasonCalendar() {
    }

    /** When a season that starts at {@code from} ends. */
    public static Instant endAfter(Instant from, ZoneId zone) {
        ZonedDateTime local = from.atZone(zone);
        ZonedDateTime end = local.toLocalDate().withDayOfMonth(1).plusMonths(1).atStartOfDay(zone);
        if (Duration.between(from, end.toInstant()).compareTo(SHORTEST) < 0) {
            end = end.toLocalDate().plusMonths(1).atStartOfDay(zone);
        }
        return end.toInstant();
    }
}
