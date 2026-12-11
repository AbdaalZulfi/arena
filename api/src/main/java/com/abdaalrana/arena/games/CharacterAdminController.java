package com.abdaalrana.arena.games;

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
import com.abdaalrana.arena.common.MediaUrls;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.CreateCharacterRequest;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.UpdateCharacterRequest;
import com.abdaalrana.arena.leagues.ReadDtos.CharacterDto;

/** Admin adds heroes when MLBB releases them (PLAN.md 3.4). Global per game. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class CharacterAdminController {

    private final CharacterRepository characters;
    private final GameRegistry games;
    private final EventLog events;
    private final MediaUrls media;

    public CharacterAdminController(CharacterRepository characters, GameRegistry games, EventLog events, MediaUrls media) {
        this.characters = characters;
        this.games = games;
        this.events = events;
        this.media = media;
    }

    @PostMapping("/v1/characters")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public CharacterDto create(@Valid @RequestBody CreateCharacterRequest body, @AuthenticationPrincipal AuthUser user) {
        games.find(body.gameId()).orElseThrow(() -> ApiException.badRequest("UNKNOWN_GAME", "Unknown game."));
        String name = body.name().trim();
        if (characters.findByGameIdAndName(body.gameId(), name).isPresent()) {
            throw ApiException.conflict("CHARACTER_EXISTS", name + " already exists.");
        }
        CharacterEntity saved = characters.saveAndFlush(new CharacterEntity(body.gameId(), name, body.primaryRole().trim()));
        return changed(saved, user);
    }

    @PatchMapping("/v1/characters/{id}")
    @Transactional
    public CharacterDto update(@PathVariable Long id, @Valid @RequestBody UpdateCharacterRequest body,
            @AuthenticationPrincipal AuthUser user) {
        CharacterEntity c = characters.findById(id).orElseThrow(() -> ApiException.notFound("Hero"));
        if (body.name() != null && !body.name().trim().equals(c.getName())) {
            String name = body.name().trim();
            if (characters.findByGameIdAndName(c.getGameId(), name).isPresent()) {
                throw ApiException.conflict("CHARACTER_EXISTS", name + " already exists.");
            }
            c.setName(name);
        }
        if (body.primaryRole() != null) c.setPrimaryRole(body.primaryRole().trim());
        if (body.active() != null) c.setActive(body.active());
        characters.saveAndFlush(c);
        return changed(c, user);
    }

    private CharacterDto changed(CharacterEntity c, AuthUser user) {
        CharacterDto dto = new CharacterDto(c.getId(), c.getName(), c.getPrimaryRole(), media.upload(c.getImagePath()),
                c.getCachedImagePath() != null, c.isActive());
        events.record(null, user.id(), "characters.updated", dto);
        return dto;
    }
}
