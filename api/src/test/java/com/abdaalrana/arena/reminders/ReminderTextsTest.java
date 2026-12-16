package com.abdaalrana.arena.reminders;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.abdaalrana.arena.reminders.ReminderTexts.Text;

class ReminderTextsTest {

    @Test
    void nightlySaysWhatIsWaitingOnYou() {
        assertThat(ReminderTexts.nightly(List.of(), List.of())).isNull();
        assertThat(ReminderTexts.nightly(List.of("Rauf"), List.of())).isEqualTo(new Text("You vs Rauf is ready", "Go play it."));
        assertThat(ReminderTexts.nightly(List.of("Rauf", "Rauf"), List.of("Arsalan")))
                .isEqualTo(new Text("2 matches are ready", "You vs Rauf. Go play. 1 more needs your hero."));
        assertThat(ReminderTexts.nightly(List.of(), List.of("Arsalan")))
                .isEqualTo(new Text("You vs Arsalan: pick your hero", "It's waiting on you."));
        assertThat(ReminderTexts.nightly(List.of(), List.of("Arsalan", "Rauf", "Arsalan")))
                .isEqualTo(new Text("3 matches need your hero", "You vs Arsalan and Rauf."));
    }

    @Test
    void theOthersReadLikeAPersonWroteThem() {
        assertThat(ReminderTexts.pick(List.of("Rauf"), "Maniac Monarch"))
                .isEqualTo(new Text("Rauf is still waiting on your pick", "Pick your hero for Maniac Monarch."));
        assertThat(ReminderTexts.pick(List.of("Rauf", "Arsalan"), "Maniac Monarch").heading())
                .isEqualTo("Rauf and Arsalan are still waiting on your pick");
        assertThat(ReminderTexts.quiet(3, DayOfWeek.FRIDAY).heading()).isEqualTo("Nobody has played since Friday");
        assertThat(ReminderTexts.quiet(9, DayOfWeek.FRIDAY).heading()).isEqualTo("Nobody has played in 9 days");
        assertThat(ReminderTexts.recap(List.of("Rauf"), 8, 12, "Rauf", 5, List.of("Arsalan")))
                .isEqualTo(new Text("This week: Rauf on top", "8 wins in 12 matches. Best streak: Rauf, 5. Arsalan never showed up."));
        assertThat(ReminderTexts.recap(List.of("Rauf", "Abdaal"), 1, 2, null, 1, List.of()))
                .isEqualTo(new Text("This week: Rauf and Abdaal level", "1 win each in 2 matches."));
    }
}
