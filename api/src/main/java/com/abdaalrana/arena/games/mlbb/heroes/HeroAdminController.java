package com.abdaalrana.arena.games.mlbb.heroes;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.CreateHeroRequest;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.HeroSyncResult;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.UpdateHeroRequest;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/** Admin hero management: sync from Moonton now, or add / fix one by hand (PLAN.md 3.4). */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class HeroAdminController {

    private final CharacterRepository characters;
    private final HeroRefresh refresh;
    private final EventLog events;

    public HeroAdminController(CharacterRepository characters, HeroRefresh refresh, EventLog events) {
        this.characters = characters;
        this.refresh = refresh;
        this.events = events;
    }

    @PostMapping("/v1/mlbb/heroes/sync")
    public HeroSyncResult syncNow(@AuthenticationPrincipal AuthUser user) {
        return refresh.run(user.id());
    }

    @PostMapping("/v1/mlbb/heroes")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public HeroDto create(@Valid @RequestBody CreateHeroRequest body, @AuthenticationPrincipal AuthUser user) {
        String name = body.name().trim();
        if (characters.findByGameIdAndName(MlbbModule.GAME_ID, name).isPresent()) {
            throw ApiException.conflict("HERO_EXISTS", name + " already exists.");
        }
        CharacterEntity saved = characters.saveAndFlush(new CharacterEntity(MlbbModule.GAME_ID, name, body.primaryRole().trim()));
        return changed(saved, user);
    }

    @PatchMapping("/v1/mlbb/heroes/{id}")
    @Transactional
    public HeroDto update(@PathVariable Long id, @Valid @RequestBody UpdateHeroRequest body,
            @AuthenticationPrincipal AuthUser user) {
        CharacterEntity c = characters.findById(id).filter(h -> MlbbModule.GAME_ID.equals(h.getGameId()))
                .orElseThrow(() -> ApiException.notFound("Hero"));
        if (body.name() != null && !body.name().trim().equals(c.getName())) {
            String name = body.name().trim();
            if (characters.findByGameIdAndName(c.getGameId(), name).isPresent()) {
                throw ApiException.conflict("HERO_EXISTS", name + " already exists.");
            }
            c.setName(name);
        }
        if (body.primaryRole() != null) c.setPrimaryRole(body.primaryRole().trim());
        if (body.active() != null) c.setActive(body.active());
        characters.saveAndFlush(c);
        return changed(c, user);
    }

    private HeroDto changed(CharacterEntity c, AuthUser user) {
        HeroDto dto = HeroDto.of(c);
        events.record(null, user.id(), "characters.updated", dto);
        return dto;
    }
}
