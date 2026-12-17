package com.abdaalrana.arena.leagues;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;

class SeasonCalendarTest {

    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");

    private static Instant end(String from) {
        return SeasonCalendar.endAfter(Instant.parse(from), RIYADH);
    }

    @Test
    void endsOnTheFirstOfAMonthAndNeverInUnderFifteenDays() {
        // Season 2 started on 17 December: less than 15 days to 1 January, so it runs to 1 February.
        assertThat(end("2026-12-17T13:51:00Z")).isEqualTo("2027-01-31T21:00:00Z");
        assertThat(end("2027-01-31T21:00:00Z")).isEqualTo("2027-02-28T21:00:00Z");
        assertThat(end("2027-02-10T00:00:00Z")).isEqualTo("2027-02-28T21:00:00Z");
        assertThat(end("2027-02-20T00:00:00Z")).isEqualTo("2027-03-31T21:00:00Z");
        assertThat(end("2027-12-20T00:00:00Z")).isEqualTo("2028-01-31T21:00:00Z");
    }

    @Test
    void leapYearsCountFebruaryRight() {
        assertThat(end("2028-02-10T00:00:00Z")).isEqualTo("2028-02-29T21:00:00Z");
        assertThat(end("2028-02-20T00:00:00Z")).isEqualTo("2028-03-31T21:00:00Z");
    }
}
