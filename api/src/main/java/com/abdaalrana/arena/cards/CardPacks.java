package com.abdaalrana.arena.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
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
 * card is inside when someone holds it (scratching takes it from them), else by its rarity (Rarity.oneIn);
 * otherwise it's a dud. Decided when the pack is made. Later, maybe (owner): packs for every player.
 */
@Service
public class CardPacks {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final CardService cards;
    private final RandomGenerator random;
    private final EventLog events;
    private final Notifier notifier;

    public CardPacks(JdbcClient jdbc, Clock clock, CardService cards, RandomGenerator random, EventLog events, Notifier notifier) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.cards = cards;
        this.random = random;
        this.events = events;
        this.notifier = notifier;
    }

    /**
     * A tournament ended: the champion's pack. promised: the card a tournament announced before packs put
     * on the line (it's inside); null for every tournament since.
     */
    @Transactional
    public void make(Long leagueId, Long tournamentId, Long titleId, Long championId, Long promised) {
        if (championId == null) return;
        var card = cards.ofTitle(leagueId, titleId).orElse(null);
        Long to = cards.receiver(tournamentId, championId);
        if (card == null || to == null) return;
        boolean inside = promised != null || cards.activeHolder(leagueId, card.id()) != null || random.nextInt(card.oneIn()) == 0;
        int made = jdbc.sql("""
                insert into card_packs (league_id, user_id, tournament_id, card_id, inside, created_at)
                values (:l, :u, :t, :c, :in, :at) on conflict (tournament_id) do nothing""")
                .param("l", leagueId).param("u", to).param("t", tournamentId).param("c", card.id()).param("in", inside)
                .param("at", Timestamp.from(clock.instant())).update();
        if (made > 0) notifier.toUsers(List.of(to), "You won a pack", "Scratch it: " + card.name() + " might be inside.", "/cards/mine");
    }

    /** Your packs, unopened first, then the ones you opened (newest first). What's inside shows once it's opened. */
    @Transactional(readOnly = true)
    public List<PackDto> mine(Long leagueId, Long userId) {
        Map<Long, CardRefDto> refs = cards.refs();
        List<PackDto> out = new ArrayList<>();
        jdbc.sql("""
                select p.id, p.tournament_id, ti.name, p.inside, p.created_at, p.opened_at, p.card_id
                from card_packs p join tournaments t on t.id = p.tournament_id join titles ti on ti.id = t.title_id
                where p.league_id = :l and p.user_id = :u
                order by p.opened_at is not null, coalesce(p.opened_at, p.created_at) desc, p.id desc limit 60""")
                .param("l", leagueId).param("u", userId)
                .query((rs, n) -> {
                    boolean opened = rs.getTimestamp(6) != null;
                    // What it's for shows from the start; whether it was inside only once it's scratched.
                    return out.add(new PackDto(rs.getLong(1), rs.getLong(2), rs.getString(3), refs.get(rs.getLong(7)), rs.getTimestamp(5).toInstant(),
                            opened ? rs.getTimestamp(6).toInstant() : null, opened ? rs.getBoolean(4) : null));
                }).list();
        return out;
    }

    /** Scratches your pack: its card is yours (taken from whoever holds it), or it was a dud. Again: the same. */
    @Transactional
    public PackDto open(Long leagueId, Long packId, Long userId) {
        record Row(Long userId, Long tournamentId, Long cardId, boolean inside, boolean opened) {
        }
        Row p = jdbc.sql("select user_id, tournament_id, card_id, inside, opened_at is not null from card_packs where id = :p and league_id = :l for update")
                .param("p", packId).param("l", leagueId)
                .query((rs, n) -> new Row(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getBoolean(4), rs.getBoolean(5))).optional()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "There's no such pack."));
        if (!userId.equals(p.userId())) throw new ApiException(HttpStatus.FORBIDDEN, "NOT_YOUR_PACK", "Only its owner opens a pack.");
        if (!p.opened()) {
            jdbc.sql("update card_packs set opened_at = :at where id = :p").param("at", Timestamp.from(clock.instant())).param("p", packId).update();
            if (p.inside()) {
                Long was = cards.holder(leagueId, p.cardId()).orElse(null);
                cards.give(leagueId, p.tournamentId(), p.cardId(), userId);
                if (was != null && !was.equals(userId)) {
                    String name = cards.ref(p.cardId()).map(CardRefDto::name).orElse("A card");
                    notifier.toUsers(List.of(was), name + " is gone", "It came out of somebody's pack.", "/cards/mine");
                }
            }
            // Your screens and its old holder's refresh; it never says which card or whose.
            events.record(leagueId, userId, "card.pack", Map.of());
        }
        return mine(leagueId, userId).stream().filter(x -> x.id().equals(packId)).findFirst().orElseThrow();
    }
}
