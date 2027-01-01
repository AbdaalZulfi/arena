package com.abdaalrana.arena.cards;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.cards.CardDtos.CardDto;
import com.abdaalrana.arena.cards.CardDtos.CardRefDto;
import com.abdaalrana.arena.cards.CardDtos.MyCardDto;
import com.abdaalrana.arena.cards.CardDtos.PlayDto;
import com.abdaalrana.arena.cards.power.CardPowers;
import org.springframework.beans.factory.ObjectProvider;

/**
 * Who holds which power card, and how cards change hands (PLAN.md 3.9). Cards are won in packs
 * (CardPacks): a tournament's champion scratches one for its title's card.
 */
@Service
public class CardService {

    private final JdbcClient jdbc;
    private final Clock clock;
    /** Lazily: some powers use tournaments, which use this service. */
    private final ObjectProvider<CardPowers> powers;

    public CardService(JdbcClient jdbc, Clock clock, ObjectProvider<CardPowers> powers) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.powers = powers;
    }

    /** Every card of the league's game, and whether somebody in the league holds it. Never who. */
    @Transactional(readOnly = true)
    public List<CardDto> list(Long leagueId) {
        return jdbc.sql("""
                select c.id, c.key, c.name, c.kind, c.title_id, t.name, c.description, c.cooldown, c.game_id,
                       exists (select 1 from card_holds h where h.league_id = l.id and h.card_id = c.id and h.until is null)
                from leagues l join cards c on c.game_id = l.game_id join titles t on t.id = c.title_id
                where l.id = :l order by c.id""")
                .param("l", leagueId)
                .query((rs, n) -> new CardDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), Rarity.RARE.id(), rs.getLong(5),
                        rs.getString(6), rs.getString(7), rs.getString(8),
                        PlayDto.of(powers.getObject().of(rs.getString(9), rs.getString(2))), rs.getBoolean(10)))
                .list();
    }

    /** The cards a player holds in a league: only ever shown to that player. */
    @Transactional(readOnly = true)
    public List<MyCardDto> mine(Long leagueId, Long userId) {
        return jdbc.sql("""
                select h.card_id, h.rarity, h.since, h.tournament_id, ti.name
                from card_holds h left join tournaments x on x.id = h.tournament_id left join titles ti on ti.id = x.title_id
                where h.league_id = :l and h.user_id = :u and h.until is null order by h.since desc""")
                .param("l", leagueId).param("u", userId)
                .query((rs, n) -> new MyCardDto(rs.getLong(1), Rarity.ofLevel(rs.getInt(2)).id(), rs.getTimestamp(3).toInstant(), (Long) rs.getObject(4),
                        rs.getString(5)))
                .list();
    }

    /** Every card by id, as a tournament names it. */
    @Transactional(readOnly = true)
    public java.util.Map<Long, CardRefDto> refs() {
        java.util.Map<Long, CardRefDto> out = new java.util.HashMap<>();
        jdbc.sql("select id, key, name, kind from cards")
                .query((rs, n) -> out.put(rs.getLong(1), new CardRefDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4)))).list();
        return out;
    }

    /** The card on the line in a tournament, for its DTO. */
    @Transactional(readOnly = true)
    public Optional<CardRefDto> ref(Long cardId) {
        if (cardId == null) return Optional.empty();
        return jdbc.sql("select id, key, name, kind from cards where id = :c").param("c", cardId)
                .query((rs, n) -> new CardRefDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4))).optional();
    }

    public Optional<Long> holder(Long leagueId, Long cardId) {
        return jdbc.sql("select user_id from card_holds where league_id = :l and card_id = :c and until is null")
                .param("l", leagueId).param("c", cardId).query(Long.class).optional();
    }

    /** A title's power card: the tournament's power-up. */
    public record TitleCard(Long id, String name) {
    }

    public Optional<TitleCard> ofTitle(Long leagueId, Long titleId) {
        return jdbc.sql("""
                select c.id, c.name from cards c join leagues l on l.game_id = c.game_id
                where l.id = :l and c.title_id = :t""")
                .param("l", leagueId).param("t", titleId)
                .query((rs, n) -> new TitleCard(rs.getLong(1), rs.getString(2))).optional();
    }

    /** Who holds the card, if they're still in the league; one who left loses it here. */
    @Transactional
    public Long activeHolder(Long leagueId, Long cardId) {
        Long holder = holder(leagueId, cardId).orElse(null);
        if (holder != null && !active(leagueId, holder)) {
            end(leagueId, cardId);
            return null;
        }
        return holder;
    }

    /**
     * Who gets a tournament's pack: the champion, or, when they have no login (they can't
     * play cards), the runner-up (the other entrant with a login who won the most games in it).
     */
    public Long receiver(Long tournamentId, Long championId) {
        return hasLogin(championId) ? championId : runnerUp(tournamentId, championId);
    }

    /**
     * The card is the user's now, in this rarity, taken from whoever held it (a pack opened). One who holds it
     * already keeps the better of the two copies: defending a title never turns a legendary into a rare.
     * Returns the rarity they hold it in.
     */
    @Transactional
    public Rarity give(Long leagueId, Long tournamentId, Long cardId, Long userId, Rarity rarity) {
        // One at a time per card: two packs for it opened together don't both end the same hold.
        jdbc.sql("select id from cards where id = :c for update").param("c", cardId).query(Long.class).single();
        Long current = holder(leagueId, cardId).orElse(null);
        if (userId.equals(current)) {
            return Rarity.ofLevel(jdbc.sql("""
                    update card_holds set rarity = greatest(rarity, :r)
                    where league_id = :l and card_id = :c and until is null returning rarity""")
                    .param("r", rarity.level()).param("l", leagueId).param("c", cardId).query(Integer.class).single());
        }
        end(leagueId, cardId);
        jdbc.sql("""
                insert into card_holds (league_id, card_id, user_id, tournament_id, rarity, since)
                values (:l, :c, :u, :t, :r, :at)""")
                .param("l", leagueId).param("c", cardId).param("u", userId).param("t", tournamentId).param("r", rarity.level())
                .param("at", Timestamp.from(clock.instant())).update();
        return rarity;
    }

    /** A card that was used up after all wasn't (a Challenge called off): the user holds the same copy again. */
    @Transactional
    public void giveBack(Long leagueId, Long tournamentId, Long cardId, Long userId) {
        Rarity had = jdbc.sql("""
                select rarity from card_holds where league_id = :l and card_id = :c and user_id = :u
                order by since desc, id desc limit 1""")
                .param("l", leagueId).param("c", cardId).param("u", userId).query(Integer.class).optional()
                .map(Rarity::ofLevel).orElse(Rarity.RARE);
        give(leagueId, tournamentId, cardId, userId, had);
    }

    private Long runnerUp(Long tournamentId, Long championId) {
        return jdbc.sql("""
                select e.user_id from tournament_entries e join users u on u.id = e.user_id and u.username is not null
                left join (
                    select m.winner_id as user_id, count(*) as wins, max(m.created_at) as latest
                    from tournament_series_matches sm join tournament_series ts on ts.id = sm.series_id
                    join matches m on m.id = sm.match_id and m.deleted_at is null
                    where ts.tournament_id = :t group by m.winner_id) w on w.user_id = e.user_id
                where e.tournament_id = :t and e.user_id <> :champion
                order by coalesce(w.wins, 0) desc, w.latest desc nulls last, e.user_id limit 1""")
                .param("t", tournamentId).param("champion", championId).query(Long.class).optional().orElse(null);
    }

    private boolean hasLogin(Long userId) {
        return jdbc.sql("select username is not null from users where id = :u").param("u", userId).query(Boolean.class).single();
    }

    private boolean active(Long leagueId, Long userId) {
        return jdbc.sql("select coalesce(bool_or(active), false) from league_members where league_id = :l and user_id = :u")
                .param("l", leagueId).param("u", userId).query(Boolean.class).single();
    }

    /** The card leaves whoever holds it: nobody holds it until it's won again (a card that's used up when played). */
    public void take(Long leagueId, Long cardId) {
        end(leagueId, cardId);
    }

    private void end(Long leagueId, Long cardId) {
        jdbc.sql("update card_holds set until = :now where league_id = :l and card_id = :c and until is null")
                .param("now", Timestamp.from(clock.instant())).param("l", leagueId).param("c", cardId).update();
    }
}
