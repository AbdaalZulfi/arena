package com.abdaalrana.arena.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.random.RandomGenerator;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.cards.CardDtos.CardRefDto;
import com.abdaalrana.arena.cards.CardDtos.PackDto;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.notifications.Notifier;

/**
 * Packs (owner 2026-12-18): how power cards are won. Every tournament's power-up is its title's card;
 * when it ends the champion gets a pack for it (one without a login can't play cards: the runner-up). The
 * card is always inside (owner 2026-12-18: "if you win a title, you get the power up that's linked to
 * it"); scratching takes it from whoever holds it. **Which copy** is even odds, the rare one or the legendary
 * one (owner 2027-01-01), rolled for every pack: a title that changes hands does not pass its holder's copy on,
 * and a champion who defended it scratches again and keeps the better one. Packs made before that may have been duds and stay as they were. Later, maybe (owner): packs
 * for every player.
 */
@Service
public class CardPacks {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final CardService cards;
    private final EventLog events;
    private final Notifier notifier;
    private final RandomGenerator random;

    public CardPacks(JdbcClient jdbc, Clock clock, CardService cards, EventLog events, Notifier notifier, RandomGenerator random) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.cards = cards;
        this.events = events;
        this.notifier = notifier;
        this.random = random;
    }

    /**
     * A tournament ended: the champion's pack, with the title's card inside. promised: the card a
     * tournament announced before packs put on the line; null for every tournament since.
     */
    @Transactional
    public void make(Long leagueId, Long tournamentId, Long titleId, Long championId, Long promised) {
        if (championId == null) return;
        var card = cards.ofTitle(leagueId, titleId).orElse(null);
        Long to = cards.receiver(tournamentId, championId);
        if (card == null || to == null) return;
        int made = jdbc.sql("""
                insert into card_packs (league_id, user_id, tournament_id, card_id, inside, rarity, created_at)
                values (:l, :u, :t, :c, :in, :r, :at) on conflict (tournament_id) do nothing""")
                .param("l", leagueId).param("u", to).param("t", tournamentId).param("c", card.id()).param("in", true)
                .param("r", Rarity.roll(random).level())
                .param("at", Timestamp.from(clock.instant())).update();
        if (made > 0) notifier.toUsers(List.of(to), "You won a pack", "Scratch it: " + card.name() + " is inside, rare or legendary.", "/cards/mine");
    }

    /**
     * A Challenge's winner took a title: its power card goes with it (owner 2026-12-18), as a pack of theirs
     * to scratch. Only theirs: a winner who can't play cards gets none (no runner-up in a Challenge).
     */
    @Transactional
    public void makeForWinner(Long leagueId, Long tournamentId, Long titleId, Long winnerId) {
        if (winnerId == null || !winnerId.equals(cards.receiver(tournamentId, winnerId))) return;
        make(leagueId, tournamentId, titleId, winnerId, null);
    }

    /** Your packs, unopened first, then the ones you opened (newest first). What's inside shows once it's opened. */
    @Transactional(readOnly = true)
    public List<PackDto> mine(Long leagueId, Long userId) {
        return packs("p.league_id = :l and p.user_id = :u order by p.opened_at is not null, coalesce(p.opened_at, p.created_at) desc, p.id desc limit 60",
                Map.of("l", leagueId, "u", userId));
    }

    private List<PackDto> packs(String where, Map<String, Object> params) {
        Map<Long, CardRefDto> refs = cards.refs();
        return jdbc.sql("""
                select p.id, p.tournament_id, ti.name, p.inside, p.created_at, p.opened_at, p.card_id, p.rarity
                from card_packs p join tournaments t on t.id = p.tournament_id join titles ti on ti.id = t.title_id
                where """ + " " + where)
                .params(params)
                // What it's for shows from the start; whether it was inside, and as what, only once it's scratched.
                .query((rs, n) -> {
                    boolean opened = rs.getTimestamp(6) != null;
                    return new PackDto(rs.getLong(1), rs.getLong(2), rs.getString(3), refs.get(rs.getLong(7)), rs.getTimestamp(5).toInstant(),
                            opened ? rs.getTimestamp(6).toInstant() : null, opened ? rs.getBoolean(4) : null,
                            opened && rs.getBoolean(4) ? Rarity.ofLevel(rs.getInt(8)).id() : null);
                }).list();
    }

    /** Scratches your pack: its card is yours, taken from whoever holds it (an old pack may be a dud). Again: the same. */
    @Transactional
    public PackDto open(Long leagueId, Long packId, Long userId) {
        record Row(Long userId, Long tournamentId, Long cardId, boolean inside, boolean opened, Rarity rarity) {
        }
        Row p = jdbc.sql("select user_id, tournament_id, card_id, inside, opened_at is not null, rarity from card_packs where id = :p and league_id = :l for update")
                .param("p", packId).param("l", leagueId)
                .query((rs, n) -> new Row(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getBoolean(4), rs.getBoolean(5),
                        Rarity.ofLevel(rs.getInt(6)))).optional()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "There's no such pack."));
        if (!userId.equals(p.userId())) throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_PACK", "Only its owner opens a pack.");
        if (!p.opened()) {
            jdbc.sql("update card_packs set opened_at = :at where id = :p").param("at", Timestamp.from(clock.instant())).param("p", packId).update();
            if (p.inside()) {
                Long was = cards.holder(leagueId, p.cardId()).orElse(null);
                Rarity now = cards.give(leagueId, p.tournamentId(), p.cardId(), userId, p.rarity());
                // They had the legendary already: that is the card they see, not a rare one they don't get.
                if (now != p.rarity()) jdbc.sql("update card_packs set rarity = :r where id = :p").param("r", now.level()).param("p", packId).update();
                if (was != null && !was.equals(userId)) {
                    String name = cards.ref(p.cardId()).map(CardRefDto::name).orElse("A card");
                    notifier.toUsers(List.of(was), name + " is gone", "It came out of somebody's pack.", "/cards/mine");
                }
            }
            // Your screens and its old holder's refresh; it never says which card or whose.
            events.record(leagueId, userId, "card.pack", Map.of());
        }
        return packs("p.id = :p", Map.of("p", packId)).get(0);
    }
}
