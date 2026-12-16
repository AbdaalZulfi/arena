package com.abdaalrana.arena.tournaments;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Objects;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.notifications.Notifier;

/**
 * What a tournament tells people by push (PLAN.md 3.10): one heading and one short line each, in the
 * league's voice (the winner is celebrated, the dethroned get no mercy). Called inside the write; the
 * Notifier sends after it commits. A tap opens the tournament.
 */
@Component
public class TournamentPushes {

    private final Notifier notifier;
    private final JdbcClient jdbc;
    private final Clock clock;

    public TournamentPushes(Notifier notifier, JdbcClient jdbc, Clock clock) {
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** A new tournament: everyone but the admin who announced it. */
    void announced(Tournament t, Long actorId) {
        String closes = "Entries close in " + inWords(Duration.between(clock.instant(), t.getJoinBy())) + ".";
        String body = t.getDefenderUserId() != null
                ? name(t.getDefenderUserId()) + " defends it. " + closes
                : "Nobody holds it yet. " + closes;
        notifier.toLeague(t.getLeagueId(), List.of(actorId), "New title up for grabs: " + title(t), body, path(t));
    }

    /** An hour before entries close: everyone who hasn't joined. */
    void closingSoon(Tournament t, Collection<Long> entrants) {
        notifier.toLeague(t.getLeagueId(), entrants, "Last call: " + title(t), "Entries close within the hour. Scared?", path(t));
    }

    /** It's live: its players. */
    void started(Tournament t, Collection<Long> entrants, Long actorId) {
        notifier.toUsers(without(entrants, actorId), title(t) + " is live", "Pick your hero for your first match.", path(t));
    }

    /** Cancelled: its players. auto: fewer than two had joined when entries closed. */
    void cancelled(Tournament t, Collection<Long> entrants, Long actorId, boolean auto) {
        notifier.toUsers(without(entrants, actorId), title(t) + " is off",
                auto ? "Fewer than two joined. Nobody wins it." : "The admin called it off. Nobody wins it.", path(t));
    }

    /** A later match now has both players (a rung, the final, a decider): tell them. */
    void ready(Tournament t, TournamentSeries s, String stage) {
        String a = name(s.getPlayer1Id());
        String b = name(s.getPlayer2Id());
        notifier.toUsers(List.of(s.getPlayer1Id(), s.getPlayer2Id()), "You're up: " + stage,
                a + " vs " + b + " for " + title(t) + ". Pick your hero.", path(t));
    }

    /**
     * A match is decided: the league, but not its two players or anyone already told they're up (not).
     * stage: where it was and how it stands. next: the match it settled, if any.
     */
    void result(Tournament t, Collection<Long> not, Long winnerId, Long loserId, String stage, TournamentSeries next, String nextStage) {
        String body = next == null ? stage
                : stage + " Next: " + name(next.getPlayer1Id()) + " vs " + name(next.getPlayer2Id()) + ", " + nextStage + ".";
        notifier.toLeague(t.getLeagueId(), not, "♛ " + name(winnerId) + " beat " + name(loserId), body, path(t));
    }

    /** Someone else is one win from the title: its holder, once per challenger. */
    void danger(Tournament t, Long holder, List<Long> challengers) {
        String who = String.join(" and ", challengers.stream().map(this::name).toList());
        notifier.toUsers(List.of(holder), who + (challengers.size() == 1 ? " is" : " are") + " one win from your title",
                title(t) + " is on the line.", path(t));
    }

    /** The champion, the one they took it from, and everyone else, each told their own way. */
    void champion(Tournament t, Long championId, Long previousHolder) {
        String champ = name(championId);
        String title = title(t);
        boolean defended = Objects.equals(championId, previousHolder);
        notifier.toUsers(List.of(championId), "♛ You took " + title, defended ? "Defended. Still yours." : "It's yours. Now defend it.", path(t));
        if (previousHolder != null && !defended) {
            notifier.toUsers(List.of(previousHolder), champ + " took " + title + " from you", "Dethroned. Everyone saw it.", path(t));
        }
        String body = defended ? "Defended it. Again." : previousHolder != null ? "Took it from " + name(previousHolder) + "." : "First ever to hold it.";
        List<Long> told = new ArrayList<>(List.of(championId));
        if (previousHolder != null) told.add(previousHolder);
        notifier.toLeague(t.getLeagueId(), told, "♛ " + champ + " took " + title, body, path(t));
    }

    // ------------------------------------------------------------------ helpers

    /** "1d 4h", "5h", "20m": rounded to the nearest unit shown, so 4h59m59s reads 5h. */
    static String inWords(Duration d) {
        long minutes = Math.max(1, (d.getSeconds() + 30) / 60);
        if (minutes >= 60) minutes = Math.round(minutes / 60.0) * 60;
        long days = minutes / 1440;
        long hours = (minutes % 1440) / 60;
        if (days > 0) return days + "d" + (hours > 0 ? " " + hours + "h" : "");
        if (hours > 0) return hours + "h";
        return minutes + "m";
    }

    private static List<Long> without(Collection<Long> ids, Long actorId) {
        return ids.stream().filter(id -> !Objects.equals(id, actorId)).toList();
    }

    private static String path(Tournament t) {
        return "/tournaments/" + t.getId();
    }

    private String title(Tournament t) {
        return jdbc.sql("select name from titles where id = :id").param("id", t.getTitleId()).query(String.class).single();
    }

    String name(Long userId) {
        return jdbc.sql("select name from users where id = :id").param("id", userId).query(String.class).optional().orElse("Someone");
    }
}
