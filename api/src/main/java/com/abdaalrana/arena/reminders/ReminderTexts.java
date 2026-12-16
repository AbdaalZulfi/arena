package com.abdaalrana.arena.reminders;

import java.time.DayOfWeek;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;

/** What each reminder says (PLAN.md 3.10): one heading and one short line, in the league's voice. */
final class ReminderTexts {

    record Text(String heading, String body) {
    }

    private ReminderTexts() {
    }

    /**
     * The evening reminder: what's waiting on you. ready and toPick: your opponents, one per match
     * (someone you play twice is in there twice). Null when nothing is waiting on you.
     */
    static Text nightly(List<String> ready, List<String> toPick) {
        int r = ready.size();
        int p = toPick.size();
        if (r > 0) {
            String more = p == 0 ? "" : " " + p + " more " + (p == 1 ? "needs" : "need") + " your hero.";
            return r == 1
                    ? new Text("You vs " + ready.get(0) + " is ready", "Go play it." + more)
                    : new Text(r + " matches are ready", "You vs " + names(ready) + ". Go play." + more);
        }
        if (p == 0) return null;
        return p == 1
                ? new Text("You vs " + toPick.get(0) + ": pick your hero", "It's waiting on you.")
                : new Text(p + " matches need your hero", "You vs " + names(toPick) + ".");
    }

    /** Hours after your opponents picked, and you still haven't. */
    static Text pick(List<String> opponents, String title) {
        List<String> who = opponents.stream().distinct().toList();
        return new Text(names(who) + (who.size() == 1 ? " is" : " are") + " still waiting on your pick",
                "Pick your hero for " + title + ".");
    }

    /** Nobody has played for days. */
    static Text quiet(long days, DayOfWeek lastPlayed) {
        String since = days < 7 ? "since " + lastPlayed.getDisplayName(TextStyle.FULL, Locale.ENGLISH) : "in " + days + " days";
        return new Text("Nobody has played " + since, "Spin the wheel. Someone has to.");
    }

    /** The week in one line. streakOf null: no streak worth a mention. */
    static Text recap(List<String> leaders, int wins, int matches, String streakOf, int streak, List<String> absent) {
        String heading = leaders.size() == 1 ? "This week: " + leaders.get(0) + " on top" : "This week: " + names(leaders) + " level";
        StringBuilder body = new StringBuilder();
        body.append(wins).append(wins == 1 ? " win" : " wins").append(leaders.size() > 1 ? " each" : "")
                .append(" in ").append(matches).append(matches == 1 ? " match." : " matches.");
        if (streakOf != null) body.append(" Best streak: ").append(streakOf).append(", ").append(streak).append('.');
        if (!absent.isEmpty()) body.append(' ').append(names(absent)).append(" never showed up.");
        return new Text(heading, body.toString());
    }

    /** "Rauf", "Rauf and Arsalan", "Rauf, Arsalan and Abdaal"; each name once. */
    static String names(List<String> list) {
        List<String> n = list.stream().distinct().toList();
        if (n.size() == 1) return n.get(0);
        return String.join(", ", n.subList(0, n.size() - 1)) + " and " + n.get(n.size() - 1);
    }
}
