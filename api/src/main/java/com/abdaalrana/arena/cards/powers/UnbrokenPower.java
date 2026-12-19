package com.abdaalrana.arena.cards.powers;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.OutsideContext;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.common.ApiException;

/**
 * Unbroken (owner 2026-12-18, in place of Recharge): a card of yours that a defence stopped in a
 * tournament that's still on is ready again. Stopped: a guard that was up blocked it (Ward), or it was
 * answered (Freeze, Mirror). Only that: a card that did what it does stays spent. Core's cooldown counts a
 * card's plays only after the latest play that names it as its target card, so naming it here is all it
 * takes.
 */
@Component
public class UnbrokenPower implements OutsidePower {

    private final JdbcClient jdbc;

    public UnbrokenPower(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String key() {
        return "unbroken";
    }

    @Override
    public boolean inMatch() {
        return true;
    }

    @Override
    public String prompt() {
        return "Bring back which card?";
    }

    @Override
    public String whyNot(OutsideContext o) {
        return choices(o).isEmpty() ? "None of your cards was stopped in a tournament that's on." : null;
    }

    /**
     * Your cards whose last play was stopped, in a tournament that's live, and that nothing has brought
     * back since.
     */
    @Override
    public List<Choice> choices(OutsideContext o) {
        return jdbc.sql("""
                select c.id, c.name, c.key from card_holds h
                join cards c on c.id = h.card_id
                join card_plays p on p.league_id = h.league_id and p.user_id = h.user_id and p.card_id = c.id
                join tournaments t on t.id = p.tournament_id and t.status = 'live'
                where h.league_id = :l and h.user_id = :u and h.until is null and c.key <> :me
                  and p.id = (select max(x.id) from card_plays x
                              where x.league_id = h.league_id and x.user_id = h.user_id and x.card_id = c.id)
                  and (p.state = 'blocked'
                       or (p.state = 'cancelled' and exists (select 1 from card_plays r where r.response_to = p.id)))
                  and not exists (select 1 from card_plays b
                                  where b.league_id = h.league_id and b.user_id = h.user_id and b.target_card_id = c.id
                                    and b.state = 'applied' and b.played_at >= p.played_at)
                order by c.id""")
                .param("l", o.leagueId()).param("u", o.userId()).param("me", key())
                .query((rs, n) -> new Choice(rs.getLong(1), rs.getString(2), "Bring back " + rs.getString(2), null, rs.getString(3))).list();
    }

    @Override
    public Used use(OutsideContext o, Long choiceId) {
        Choice card = choices(o).stream().filter(c -> c.id().equals(choiceId)).findFirst()
                .orElseThrow(() -> ApiException.conflict("NOT_STOPPED", "Choose a card of yours that was stopped."));
        o.effects().card(Kind.CARD_RECHARGED, o.userId(), card.id());
        return new Used(o.me() + " brought a stopped card back.", card.label() + " is ready again.", null, null, null, card.id());
    }
}
