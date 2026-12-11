package com.abdaalrana.arena.users;

import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueMember;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;

/**
 * A player's display name (PLAN.md 3.1), the one everyone sees, guests included. Usernames are only
 * for signing in and never shown publicly. Rules: 1-40 letters, digits, spaces and .'_-, trimmed,
 * and no two players with the same name (ignoring case), so standings and History are never
 * ambiguous. A rename tells every league the player is in to refresh its player list.
 */
@Service
public class PlayerNames {

    private static final Pattern ALLOWED = Pattern.compile(AdminUserDtos.NAME_PATTERN);

    private final UserRepository users;
    private final LeagueMemberRepository members;
    private final EventLog events;

    public PlayerNames(UserRepository users, LeagueMemberRepository members, EventLog events) {
        this.users = users;
        this.members = members;
        this.events = events;
    }

    /** Renames inside the caller's transaction. No-op when the name is unchanged. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void rename(UserAccount user, String raw, Long actorUserId) {
        String name = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
        if (name.equals(user.getName())) return;
        if (name.isEmpty() || !ALLOWED.matcher(name).matches()) {
            throw ApiException.badRequest("BAD_NAME", "Names are 1-40 letters, digits, spaces and .'_-");
        }
        users.findByNameIgnoreCase(name).filter(other -> !other.getId().equals(user.getId())).ifPresent(other -> {
            throw ApiException.conflict("NAME_TAKEN", "Another player is already called " + other.getName() + ".");
        });
        user.setName(name);
        users.saveAndFlush(user);
        for (LeagueMember m : members.findByUserId(user.getId())) {
            events.record(m.getLeagueId(), actorUserId, "lists.updated", new ListsUpdated("members"));
        }
    }
}
