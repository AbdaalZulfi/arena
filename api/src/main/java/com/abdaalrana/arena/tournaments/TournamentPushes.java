package com.abdaalrana.arena.tournaments;

import com.abdaalrana.arena.cards.CardService;
import java.time.Clock;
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

    private final CardService cards;

    private final Notifier notifier;
    private final JdbcClient jdbc;
    private final Clock clock;

    public TournamentPushes(Notifier notifier, JdbcClient jdbc, Clock clock, CardService cards) {
        this.notifier = notifier;
        this.cards = cards;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** A new tournament: everyone but the admin who announced it. */
    void announced(Tournament t, Long actorId) {
        String body = t.getDefenderUserId() != null ? name(t.getDefenderUserId()) + " defends it. Join in." : "Nobody holds it yet. Join in.";
        // One that starts by itself says so: an hour to join or leave.
        if (t.getStartsAt() != null) body = body + " It starts in an hour.";
        notifier.toLeague(t.getLeagueId(), actorId == null ? List.of() : List.of(actorId), "New title up for grabs: " + title(t), body, path(t));
    }

    /** Your card's title is up in a new tournament: only you hear of it (nobody else knows you hold it). */
    void cardAtStake(Tournament t, String card, Long holderId) {
        notifier.toUsers(List.of(holderId), "Your " + card + " is on the line", title(t) + " is up. Join to keep it.", path(t));
    }

    /** The next game of a series is on (user decision 2026-12-17: every game is its own round): both its players. */
    void nextGame(Tournament t, TournamentSeries s, int game, String role, int wins1, int wins2) {
        String score = name(s.getPlayer1Id()) + " " + wins1 + "–" + wins2 + " " + name(s.getPlayer2Id());
        notifier.toUsers(List.of(s.getPlayer1Id(), s.getPlayer2Id()), "Game " + game + (role == null ? "" : ": " + role),
                score + ". New hands are in: pick your hero.", path(t));
    }

    /** It's live: its players. */
    void started(Tournament t, Collection<Long> entrants, Long actorId) {
        notifier.toUsers(without(entrants, actorId), title(t) + " is live",
                Bracket.LUCKY_LIVES.equals(t.getFormat()) ? "Roll your lives, then pick your hero." : "Pick your hero for your first match.", path(t));
    }

    /** The admin started it over before anyone had played: its players. */
    void restarted(Tournament t, Collection<Long> entrants, Long actorId) {
        notifier.toUsers(without(entrants, actorId), title(t) + " starts over", Bracket.LUCKY_LIVES.equals(t.getFormat()) ? "Roll your lives, then pick your hero." : "New draw, new hands. Pick your hero for your first match.", path(t));
    }

    /** The Climb: they moved a step, and a hero they had picked for a game still to play went back. */
    void pickAgain(Tournament t, Long player, int step) {
        notifier.toUsers(List.of(player), step == 0 ? "You're back on the ground" : "You're on step " + step + " now",
                "New heroes for your next game. Pick again.", path(t));
    }

    /** Lucky Lives, The Climb and Bounty: a new round's games are on. Each of its players once, however many games they have in it. */
    void round(Tournament t, int round, Collection<Long> players) {
        notifier.toUsers(List.copyOf(players), "Round " + round + " is on", "Your games for " + title(t) + " are up. Pick your heroes.", path(t));
    }

    /** The Joust: its last round is on, where everyone has their Charge. Each of its players once. */
    void charges(Tournament t, Collection<Long> players) {
        notifier.toUsers(List.copyOf(players), "Last round", "Everyone has one Charge now. Call it before you see your heroes.", path(t));
    }

    /** The Joust: a player called their Charge on a game. The one they play hears it, also when they have picked already. */
    void charged(Tournament t, Long player, Long opponent) {
        notifier.toUsers(List.of(opponent), name(player) + " charges at you", "Whoever wins this one takes a win from the other.", path(t));
    }

    /** Cancelled by the admin: its players. */
    void cancelled(Tournament t, Collection<Long> entrants, Long actorId) {
        notifier.toUsers(without(entrants, actorId), title(t) + " is off", "The admin called it off. Nobody wins it.", path(t));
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
        champion(t, championId, previousHolder, null);
    }

    /** dethroned: what the one who lost the title is told instead of the usual. */
    void champion(Tournament t, Long championId, Long previousHolder, String dethroned) {
        String champ = name(championId);
        String title = title(t);
        boolean defended = Objects.equals(championId, previousHolder);
        notifier.toUsers(List.of(championId), "♛ You took " + title, defended ? "Defended. Still yours." : "It's yours. Now defend it.", path(t));
        if (previousHolder != null && !defended) {
            notifier.toUsers(List.of(previousHolder), champ + " took " + title + " from you", dethroned != null ? dethroned : "Dethroned. Everyone saw it.", path(t));
        }
        String body = defended ? "Defended it. Again." : previousHolder != null ? "Took it from " + name(previousHolder) + "." : "First ever to hold it.";
        List<Long> told = new ArrayList<>(List.of(championId));
        if (previousHolder != null) told.add(previousHolder);
        notifier.toLeague(t.getLeagueId(), told, "♛ " + champ + " took " + title, body, path(t));
    }

    /** A Challenge is on: the holder has to defend, the rest of the league hears of it. */
    void challenged(Tournament t, Long challengerId, Long holderId) {
        String who = name(challengerId);
        String title = title(t);
        String stake = titleName(t.getStakeTitleId());
        notifier.toUsers(List.of(holderId), who + " challenged you for " + title,
                "Best of 5, no cards. Win and " + stake + " is yours too.", path(t));
        notifier.toUsers(List.of(challengerId), "Your Challenge is on", "Best of 5 for " + title + ". " + stake + " is on the line.", path(t));
        notifier.toLeague(t.getLeagueId(), List.of(challengerId, holderId), who + " challenged " + name(holderId),
                "Best of 5: " + title + " against " + stake + ".", path(t));
    }

    /** A Challenge waits for its other title: the holder picks which of the challenger's they play for. */
    void stakeAsked(Tournament t, Long challengerId, Long holderId) {
        notifier.toUsers(List.of(holderId), name(challengerId) + " challenged you for " + title(t),
                "Pick which of their titles you play for.", path(t));
    }

    /** A Challenge ended and the challenger lost: their title on the line went to the holder. */
    void stakeTaken(Tournament t, Long championId, Long challengerId) {
        String stake = titleName(t.getStakeTitleId());
        notifier.toUsers(List.of(championId), "♛ " + stake + " is yours too", "They put it on the line and lost it.", path(t));
        notifier.toUsers(List.of(challengerId), name(championId) + " took " + stake + " from you", "You put it on the line.", path(t));
    }

    private String titleName(Long titleId) {
        return titleId == null ? "a title" : jdbc.sql("select name from titles where id = :id").param("id", titleId).query(String.class).single();
    }

    // ------------------------------------------------------------------ helpers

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
