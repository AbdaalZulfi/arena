package com.abdaalrana.arena.tags;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.GameModules;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.ReadDtos.WornTagDto;
import com.abdaalrana.arena.tags.TagDtos.TagBestDto;
import com.abdaalrana.arena.tags.TagDtos.TagDto;

/**
 * Tags (PLAN.md 9.3e): earned by playing, one worn at a time after your name. Who has which is always worked
 * out from the results, so a game fixed or deleted is right at once. league_members.tag: null (automatic:
 * the hardest you have), "none", or a key; a tag you no longer have falls back to automatic.
 */
@Service
public class TagService {

    static final String NONE = "none";

    private final JdbcClient jdbc;
    private final GameModules modules;
    private final EventLog events;

    public TagService(JdbcClient jdbc, GameModules modules, EventLog events) {
        this.jdbc = jdbc;
        this.modules = modules;
        this.events = events;
    }

    /** Every tag of the league, the hardest first. */
    @Transactional(readOnly = true)
    public List<TagDto> tags(Long leagueId) {
        List<Long> members = jdbc.sql("select user_id from league_members where league_id = :l order by sort_order, user_id")
                .param("l", leagueId).query(Long.class).list();
        return counts(leagueId).stream()
                .map(c -> new TagDto(c.tag().key(), c.tag().name(), c.tag().rarity(), c.tag().how(), c.tag().need(),
                        members.stream().map(u -> new TagBestDto(u, Math.min(c.tag().need(), c.of(u)))).toList()))
                .toList();
    }

    /** The tag each member wears in a league, by user id; no entry: none. */
    @Transactional(readOnly = true)
    public Map<Long, WornTagDto> worn(Long leagueId) {
        List<TagCount> counts = counts(leagueId);
        Map<Long, WornTagDto> out = new HashMap<>();
        jdbc.sql("select user_id, tag from league_members where league_id = :l").param("l", leagueId)
                .query(rs -> {
                    Tag t = resolve(rs.getLong(1), rs.getString(2), counts);
                    if (t != null) out.put(rs.getLong(1), new WornTagDto(t.key(), t.name(), t.rarity()));
                });
        return out;
    }

    static Tag resolve(Long userId, String wears, List<TagCount> counts) {
        if (NONE.equals(wears)) return null;
        List<Tag> mine = counts.stream().filter(c -> c.earned(userId)).map(TagCount::tag).toList();
        return mine.stream().filter(t -> t.key().equals(wears)).findFirst()
                .or(() -> mine.stream().filter(t -> !t.joke()).findFirst()).orElse(null);
    }

    /** Wear a tag you have earned, or none (null). */
    @Transactional
    public void wear(Long leagueId, Long userId, String key) {
        if (jdbc.sql("select count(*) from league_members where league_id = :l and user_id = :u")
                .param("l", leagueId).param("u", userId).query(Long.class).single() == 0) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_A_MEMBER", "You're not in this league.");
        }
        if (key != null && counts(leagueId).stream().noneMatch(c -> c.tag().key().equals(key) && c.earned(userId))) {
            throw ApiException.badRequest("NOT_YOURS", "You haven't earned that tag.");
        }
        jdbc.sql("update league_members set tag = :t where league_id = :l and user_id = :u")
                .param("t", key == null ? NONE : key).param("l", leagueId).param("u", userId).update();
        events.record(leagueId, userId, "lists.updated", new ListsUpdated("tags"));
    }

    private List<TagCount> counts(Long leagueId) {
        String gameId = jdbc.sql("select game_id from leagues where id = :l").param("l", leagueId).query(String.class)
                .optional().orElseThrow(() -> ApiException.notFound("League"));
        List<TagCount> ours = LeagueTags.of(
                jdbc.sql("""
                        select format, champion_user_id from tournaments
                        where league_id = :l and status = 'finished' order by ended_at, id""")
                        .param("l", leagueId)
                        .query((rs, n) -> new LeagueTags.Won(rs.getString(1), rs.getObject(2, Long.class))).list(),
                jdbc.sql("""
                        select title_id, user_id, since, until, defences from title_holds
                        where league_id = :l order by since, id""")
                        .param("l", leagueId)
                        .query((rs, n) -> new LeagueTags.Held(rs.getLong(1), rs.getLong(2), rs.getTimestamp(3).toInstant(),
                                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant(), rs.getInt(5))).list(),
                jdbc.sql("""
                        select champion_user_id from seasons
                        where league_id = :l and ended_at is not null order by ended_at, id""")
                        .param("l", leagueId).query((rs, n) -> rs.getObject(1, Long.class)).list());
        List<TagCount> theirs = modules.find(gameId).map(m -> m.tags(leagueId)).orElse(List.of());
        return Stream.concat(ours.stream(), theirs.stream())
                .sorted(Comparator.comparingInt(c -> Tag.RARITIES.indexOf(c.tag().rarity()))).toList();
    }
}
