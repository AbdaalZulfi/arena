package com.abdaalrana.arena.leagues;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.ReadDtos.FrameDto;

/**
 * The frame around each player's face (PLAN.md 9.3d): the title they wear, one at a time.
 * league_members.wears: null (automatic), "champion", or "title:{id}". Automatic, or a choice that no
 * longer holds: last season's champion wears gold, else the title they won most recently, else none.
 */
@Service
public class FrameService {

    static final String CHAMPION = "champion";
    static final String TITLE = "title:";

    private final JdbcClient jdbc;
    private final EventLog events;

    public FrameService(JdbcClient jdbc, EventLog events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    private record Held(Long titleId, FrameDto frame) {
    }

    private record Champion(Long userId, FrameDto frame) {
    }

    /** Each member's frame in a league, by user id; no entry: no frame. */
    @Transactional(readOnly = true)
    public Map<Long, FrameDto> frames(Long leagueId) {
        Champion champion = champion(leagueId);
        Map<Long, List<Held>> held = held(leagueId);
        Map<Long, FrameDto> out = new HashMap<>();
        jdbc.sql("select user_id, wears from league_members where league_id = :l").param("l", leagueId)
                .query((rs, n) -> {
                    Long user = rs.getLong(1);
                    FrameDto f = resolve(user, rs.getString(2), champion, held.getOrDefault(user, List.of()));
                    if (f != null) out.put(user, f);
                    return null;
                }).list();
        return out;
    }

    private static FrameDto resolve(Long user, String wears, Champion champion, List<Held> mine) {
        boolean isChampion = champion != null && user.equals(champion.userId());
        if (CHAMPION.equals(wears) && isChampion) return champion.frame();
        if (wears != null && wears.startsWith(TITLE)) {
            long id = Long.parseLong(wears.substring(TITLE.length()));
            for (Held h : mine) if (h.titleId() == id && h.frame() != null) return h.frame();
        }
        if (isChampion) return champion.frame();
        for (Held h : mine) if (h.frame() != null) return h.frame();
        return null;
    }

    /** Wear a title (or the champion's gold, or automatic again). Only what you hold now. */
    @Transactional
    public void wear(Long leagueId, Long userId, String wears, Long titleId) {
        if (jdbc.sql("select count(*) from league_members where league_id = :l and user_id = :u")
                .param("l", leagueId).param("u", userId).query(Long.class).single() == 0) {
            throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "NOT_A_MEMBER", "You're not in this league.");
        }
        String value = switch (wears == null ? "" : wears) {
            case "auto" -> null;
            case "champion" -> {
                Champion c = champion(leagueId);
                if (c == null || !c.userId().equals(userId)) throw ApiException.badRequest("NOT_YOURS", "Only last season's champion wears gold.");
                yield CHAMPION;
            }
            case "title" -> {
                if (titleId == null || held(leagueId).getOrDefault(userId, List.of()).stream().noneMatch(h -> h.titleId().equals(titleId))) {
                    throw ApiException.badRequest("NOT_YOURS", "You don't hold that title.");
                }
                yield TITLE + titleId;
            }
            default -> throw ApiException.badRequest("VALIDATION", "wears is auto, champion or title.");
        };
        jdbc.sql("update league_members set wears = :w where league_id = :l and user_id = :u")
                .param("w", value).param("l", leagueId).param("u", userId).update();
        events.record(leagueId, userId, "lists.updated", new ListsUpdated("frames"));
    }

    private Champion champion(Long leagueId) {
        return jdbc.sql("""
                select champion_user_id, name from seasons
                where league_id = :l and ended_at is not null and champion_user_id is not null
                order by ended_at desc limit 1""")
                .param("l", leagueId)
                .query((rs, n) -> new Champion(rs.getLong(1), new FrameDto(rs.getString(2) + " champion", "laurel", "gold", "royal")))
                .optional().orElse(null);
    }

    /** Titles held now in a league, per player, the most recently won first. */
    private Map<Long, List<Held>> held(Long leagueId) {
        Map<Long, List<Held>> out = new HashMap<>();
        jdbc.sql("""
                select h.user_id, h.title_id, t.name, t.frame from title_holds h join titles t on t.id = h.title_id
                where h.league_id = :l and h.until is null order by h.since desc, h.id desc""")
                .param("l", leagueId)
                .query((rs, n) -> out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                        .add(new Held(rs.getLong(2), FrameDto.of(rs.getString(3), rs.getString(4)))))
                .list();
        return out;
    }
}
