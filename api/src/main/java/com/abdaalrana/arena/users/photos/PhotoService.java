package com.abdaalrana.arena.users.photos;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueMember;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;
import com.abdaalrana.arena.users.UserRepository;

/**
 * Profile photos (user decision 2026-12-17, PLAN.md 9.3d): one 512 px JPEG per player, in the database
 * like hero portraits. Every change bumps the version (phones fetch the new one) and refreshes every
 * league the player is in.
 */
@Service
public class PhotoService {

    /** The phone sends a cropped ~512 px picture; this leaves plenty of room. */
    static final int MAX_BYTES = 2 * 1024 * 1024;

    private final JdbcClient jdbc;
    private final UserRepository users;
    private final LeagueMemberRepository members;
    private final EventLog events;
    private final Clock clock;

    public PhotoService(JdbcClient jdbc, UserRepository users, LeagueMemberRepository members, EventLog events, Clock clock) {
        this.jdbc = jdbc;
        this.users = users;
        this.members = members;
        this.events = events;
        this.clock = clock;
    }

    public record Photo(int version, byte[] content) {
    }

    /** Sets a player's photo; returns the new version. */
    @Transactional
    public int set(Long userId, byte[] upload, Long actorId) {
        if (upload == null || upload.length == 0) throw ApiException.badRequest("PHOTO_FORMAT", "Pick a JPEG or PNG photo.");
        if (upload.length > MAX_BYTES) throw ApiException.badRequest("PHOTO_TOO_BIG", "That photo is too big. Pick a smaller one.");
        users.findById(userId).orElseThrow(() -> ApiException.notFound("Player"));
        byte[] content = PhotoImages.square(upload);
        int version = jdbc.sql("""
                insert into user_photos (user_id, version, content, updated_at) values (:u, 1, :c, :at)
                on conflict (user_id) do update set version = user_photos.version + 1, content = excluded.content,
                    updated_at = excluded.updated_at
                returning version""")
                .param("u", userId).param("c", content).param("at", Timestamp.from(clock.instant()))
                .query(Integer.class).single();
        refresh(userId, actorId);
        return version;
    }

    @Transactional
    public void clear(Long userId, Long actorId) {
        users.findById(userId).orElseThrow(() -> ApiException.notFound("Player"));
        if (jdbc.sql("delete from user_photos where user_id = :u").param("u", userId).update() > 0) refresh(userId, actorId);
    }

    @Transactional(readOnly = true)
    public Optional<Integer> version(Long userId) {
        return jdbc.sql("select version from user_photos where user_id = :u").param("u", userId).query(Integer.class).optional();
    }

    @Transactional(readOnly = true)
    public Optional<Photo> photo(Long userId) {
        return jdbc.sql("select version, content from user_photos where user_id = :u").param("u", userId)
                .query((rs, n) -> new Photo(rs.getInt("version"), rs.getBytes("content"))).optional();
    }

    /** Every player's photo version, for the league's member list (no row: no photo). */
    @Transactional(readOnly = true)
    public Map<Long, Integer> versions() {
        Map<Long, Integer> out = new HashMap<>();
        jdbc.sql("select user_id, version from user_photos").query((rs, n) -> out.put(rs.getLong(1), rs.getInt(2))).list();
        return out;
    }

    private void refresh(Long userId, Long actorId) {
        for (LeagueMember m : members.findByUserId(userId)) {
            events.record(m.getLeagueId(), actorId, "lists.updated", new ListsUpdated("photos"));
        }
    }
}
