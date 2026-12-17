package com.abdaalrana.arena.tournaments;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;

import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.cards.CardService;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.ArenaEvent;

/**
 * The rematch after a Challenge (owner decision 2026-12-18): whoever loses a title to a Challenge may
 * call one rematch that season, a best of 3 against the one who took it. If they held the title's power
 * card, it stays theirs when they win the title back, and goes to the one who took it when they lose the
 * rematch or the season ends without one. Every dethroned holder gets the rematch, so a rematch never
 * tells anyone who holds the card.
 */
@Component
public class TitleRematches {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final CardService cards;
    private final TournamentPushes pushes;

    public TitleRematches(JdbcClient jdbc, Clock clock, CardService cards, TournamentPushes pushes) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.cards = cards;
        this.pushes = pushes;
    }

    /** A rematch you can call: the title, who holds it now. */
    public record Rematch(Long id, Long titleId, String titleName, Long holderId) {
    }

    private record Row(Long id, Long leagueId, Long titleId, Long userId, Long holderId, Long cardId) {
    }

    /**
     * A challenge has its champion. A rematch settles; a fresh challenge the challenger won opens a
     * rematch for the one who lost the title. Returns what the dethroned holder is told, or null for the
     * usual.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    String challengeEnded(Tournament t, Long championId, Long holderBefore) {
        Row rematch = jdbc.sql("""
                select id, league_id, title_id, user_id, holder_id, card_id from title_rematches
                where rematch_id = :t and settled_at is null""")
                .param("t", t.getId()).query(TitleRematches::row).optional().orElse(null);
        if (rematch != null) {
            if (championId.equals(rematch.userId())) {
                settle(rematch.id(), "won_back");
            } else {
                settle(rematch.id(), handOver(rematch, t.getId()) ? "lost" : "void");
            }
            return null;
        }
        if (holderBefore == null || championId.equals(holderBefore)) return null;
        Long card = jdbc.sql("""
                select h.card_id from card_holds h join cards c on c.id = h.card_id
                where h.league_id = :l and h.user_id = :u and h.until is null and c.title_id = :title""")
                .param("l", t.getLeagueId()).param("u", holderBefore).param("title", t.getTitleId())
                .query(Long.class).optional().orElse(null);
        jdbc.sql("""
                insert into title_rematches (league_id, title_id, challenge_id, season_id, user_id, holder_id, card_id, created_at)
                values (:l, :title, :t, :season, :u, :holder, :card, :at)""")
                .param("l", t.getLeagueId()).param("title", t.getTitleId()).param("t", t.getId()).param("season", t.getSeasonId())
                .param("u", holderBefore).param("holder", championId).param("card", card)
                .param("at", Timestamp.from(clock.instant())).update();
        String cardName = card == null ? null : cards.ref(card).map(c -> c.name()).orElse(null);
        return cardName == null ? "One rematch this season to win it back."
                : "One rematch this season to win it back, or " + cardName + " goes too.";
    }

    /** An admin cancelled a rematch: the chance isn't spent. */
    @Transactional(propagation = Propagation.MANDATORY)
    void cancelled(Tournament t) {
        jdbc.sql("update title_rematches set rematch_id = null where rematch_id = :t and settled_at is null").param("t", t.getId()).update();
    }

    /** The rematches you can call now: this season's, the title still held by the one who took it, not called yet. */
    public List<Rematch> open(Long leagueId, Long userId) {
        return jdbc.sql("""
                select r.id, r.title_id, ti.name, r.holder_id from title_rematches r
                join titles ti on ti.id = r.title_id
                join seasons s on s.id = r.season_id and s.is_current
                join title_holds h on h.league_id = r.league_id and h.title_id = r.title_id and h.until is null and h.user_id = r.holder_id
                join league_members m on m.league_id = r.league_id and m.user_id = r.holder_id and m.active
                where r.league_id = :l and r.user_id = :u and r.settled_at is null and r.rematch_id is null
                order by r.id""")
                .param("l", leagueId).param("u", userId)
                .query((rs, n) -> new Rematch(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getLong(4))).list();
    }

    /** The rematch you're calling, row-locked, if you can call it. */
    @Transactional(propagation = Propagation.MANDATORY)
    Rematch requireOpen(Long leagueId, Long id, Long userId) {
        jdbc.sql("select id from title_rematches where id = :id for update").param("id", id).query(Long.class).optional()
                .orElseThrow(() -> ApiException.notFound("Rematch"));
        return open(leagueId, userId).stream().filter(r -> r.id().equals(id)).findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "NO_REMATCH", "That rematch isn't yours to call any more."));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void called(Long id, Long rematchId) {
        jdbc.sql("update title_rematches set rematch_id = :t where id = :id").param("t", rematchId).param("id", id).update();
    }

    /** A season closed: every rematch not won back is over, and the cards go to whoever took the titles. */
    @EventListener
    public void onEvent(ArenaEvent event) {
        if (!"season.closed".equals(event.kind()) || event.leagueId() == null) return;
        List<Row> open = jdbc.sql("""
                select id, league_id, title_id, user_id, holder_id, card_id from title_rematches
                where league_id = :l and settled_at is null order by id""")
                .param("l", event.leagueId()).query(TitleRematches::row).list();
        for (Row r : open) settle(r.id(), handOver(r, null) ? "season_ended" : "void");
    }

    /**
     * The card goes to the one who took the title, if the one who lost it still holds the card and the
     * title is still where the challenge put it. Returns whether that was so (a rematch with no card
     * counts: the title is still theirs).
     */
    private boolean handOver(Row r, Long tournamentId) {
        boolean stillHolds = jdbc.sql("""
                select exists (select 1 from title_holds where league_id = :l and title_id = :title and until is null and user_id = :u)""")
                .param("l", r.leagueId()).param("title", r.titleId()).param("u", r.holderId()).query(Boolean.class).single();
        if (!stillHolds) return false;
        if (r.cardId() == null) return true;
        boolean cardThere = jdbc.sql("""
                select exists (select 1 from card_holds where league_id = :l and card_id = :c and until is null and user_id = :u)""")
                .param("l", r.leagueId()).param("c", r.cardId()).param("u", r.userId()).query(Boolean.class).single();
        if (!cardThere) return false;
        Long challenge = jdbc.sql("select challenge_id from title_rematches where id = :id").param("id", r.id()).query(Long.class).single();
        cards.award(r.leagueId(), tournamentId == null ? challenge : tournamentId, r.cardId(), r.holderId());
        pushes.cardHandedOver(r.leagueId(), r.cardId(), r.holderId(), r.userId(), r.titleId());
        return true;
    }

    private void settle(Long id, String outcome) {
        jdbc.sql("update title_rematches set settled_at = :at, outcome = :o where id = :id")
                .param("at", Timestamp.from(clock.instant())).param("o", outcome).param("id", id).update();
    }

    private static Row row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Row(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), (Long) rs.getObject(6));
    }
}
