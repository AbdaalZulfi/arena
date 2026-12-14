package com.abdaalrana.arena.notifications;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Queues push notifications from inside a write (PLAN.md 3.10); they go out after it commits. Only
 * users with a login can get one (a player without a login has no app to receive it).
 */
@Service
@EnableConfigurationProperties(PushProperties.class)
public class Notifier {

    private final ApplicationEventPublisher publisher;
    private final JdbcClient jdbc;

    public Notifier(ApplicationEventPublisher publisher, JdbcClient jdbc) {
        this.publisher = publisher;
        this.jdbc = jdbc;
    }

    /** To these users (those with a login). */
    public void toUsers(Collection<Long> userIds, String heading, String body, String path) {
        List<Long> ids = withLogin(userIds);
        if (!ids.isEmpty()) publisher.publishEvent(new PushMessage(ids, heading, body, path));
    }

    /** To the league's active members, except some (the one who did it, or those told separately). */
    public void toLeague(Long leagueId, Collection<Long> except, String heading, String body, String path) {
        List<Long> ids = new ArrayList<>(activeMembers(leagueId));
        ids.removeAll(Set.copyOf(except));
        toUsers(ids, heading, body, path);
    }

    public List<Long> activeMembers(Long leagueId) {
        return jdbc.sql("select user_id from league_members where league_id = :league and active order by sort_order, user_id")
                .param("league", leagueId).query(Long.class).list();
    }

    private List<Long> withLogin(Collection<Long> userIds) {
        List<Long> distinct = userIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (distinct.isEmpty()) return List.of();
        return jdbc.sql("select id from users where id in (:ids) and username is not null order by id")
                .param("ids", distinct).query(Long.class).list();
    }
}
