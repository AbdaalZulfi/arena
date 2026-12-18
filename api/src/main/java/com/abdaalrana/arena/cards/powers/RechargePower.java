package com.abdaalrana.arena.cards.powers;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.cards.power.Effects.Kind;
import com.abdaalrana.arena.cards.power.OutsideContext;
import com.abdaalrana.arena.cards.power.OutsidePower;
import com.abdaalrana.arena.common.ApiException;

/**
 * Recharge: one of your other cards is ready again, whatever its cooldown said (core's cooldown counts a
 * card's plays only after its latest Recharge: the play's target card).
 */
@Component
public class RechargePower implements OutsidePower {

    private final JdbcClient jdbc;

    public RechargePower(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String key() {
        return "recharge";
    }

    @Override
    public String prompt() {
        return "Recharge which card?";
    }

    @Override
    public List<Choice> choices(OutsideContext o) {
        return jdbc.sql("""
                select c.id, c.name, c.key from card_holds h join cards c on c.id = h.card_id
                where h.league_id = :l and h.user_id = :u and h.until is null and c.key <> :me order by c.id""")
                .param("l", o.leagueId()).param("u", o.userId()).param("me", key())
                .query((rs, n) -> new Choice(rs.getLong(1), rs.getString(2), "Recharge " + rs.getString(2), null, rs.getString(3))).list();
    }

    @Override
    public Used use(OutsideContext o, Long choiceId) {
        Choice card = choices(o).stream().filter(c -> c.id().equals(choiceId)).findFirst()
                .orElseThrow(() -> ApiException.conflict("NOT_YOUR_CARD", "Choose another card you hold."));
        o.effects().card(Kind.CARD_RECHARGED, o.userId(), card.id());
        return new Used(o.me() + " recharged a card.", card.label() + " is ready again.", null, null, null, card.id());
    }
}
