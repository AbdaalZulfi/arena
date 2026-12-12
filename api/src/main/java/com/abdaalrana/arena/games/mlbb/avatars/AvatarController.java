package com.abdaalrana.arena.games.mlbb.avatars;

import java.time.Clock;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.AvatarDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.AvatarRequest;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.heroes.CharacterRepository;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;
import com.abdaalrana.arena.leagues.LeagueMember;
import com.abdaalrana.arena.leagues.LeagueMemberRepository;

/**
 * A signed-in player picks the hero that is their face everywhere (user decision 2026-12-12), or
 * clears it to go back to automatic. Every league they play in is told, so open apps refresh.
 */
@RestController
public class AvatarController {

    private final AvatarRepository avatars;
    private final CharacterRepository characters;
    private final LeagueMemberRepository members;
    private final EventLog events;
    private final Clock clock;

    public AvatarController(AvatarRepository avatars, CharacterRepository characters, LeagueMemberRepository members,
            EventLog events, Clock clock) {
        this.avatars = avatars;
        this.characters = characters;
        this.members = members;
        this.events = events;
        this.clock = clock;
    }

    @PutMapping("/v1/mlbb/me/avatar")
    @Transactional
    public AvatarDto choose(@AuthenticationPrincipal AuthUser user, @RequestBody AvatarRequest body) {
        Long heroId = body == null ? null : body.heroId();
        if (heroId == null) {
            avatars.deleteById(user.id());
        } else {
            characters.findById(heroId).filter(c -> MlbbModule.GAME_ID.equals(c.getGameId()))
                    .orElseThrow(() -> ApiException.notFound("Hero"));
            AvatarEntity row = avatars.findById(user.id()).orElseGet(() -> new AvatarEntity(user.id(), heroId, null));
            row.setCharacterId(heroId);
            row.setUpdatedAt(clock.instant());
            avatars.save(row);
        }
        for (LeagueMember m : members.findByUserId(user.id())) {
            events.record(m.getLeagueId(), user.id(), "lists.updated", new ListsUpdated("avatars"));
        }
        return new AvatarDto(user.id(), heroId);
    }
}
