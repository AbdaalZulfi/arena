package com.abdaalrana.arena.leagues;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;

/** "Players can write in leagues they're a member of; the admin everywhere" (PLAN.md 3.1). */
@Component
public class LeagueAccess {

    private final LeagueRepository leagues;
    private final LeagueMemberRepository members;

    public LeagueAccess(LeagueRepository leagues, LeagueMemberRepository members) {
        this.leagues = leagues;
        this.members = members;
    }

    public League requireLeague(Long leagueId) {
        return leagues.findById(leagueId).orElseThrow(() -> ApiException.notFound("League"));
    }

    /** The league, if the user may write in it. */
    public League requireWriter(Long leagueId, AuthUser user) {
        League league = requireLeague(leagueId);
        if (user.isAdmin()) return league;
        if (user.personId() == null || !members.existsByLeagueIdAndPersonIdAndActiveTrue(leagueId, user.personId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "NOT_A_MEMBER", "You're not a player in this league.");
        }
        return league;
    }
}
