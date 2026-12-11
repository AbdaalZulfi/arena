package com.abdaalrana.arena.media;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Objects;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.common.MediaUrls;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.CharacterEntity;
import com.abdaalrana.arena.games.CharacterRepository;
import com.abdaalrana.arena.people.Person;
import com.abdaalrana.arena.people.PersonRepository;

/**
 * Player photos (own photo, or any as admin) and hero pictures (admin), PLAN.md 6.3. Shared to
 * every phone through /uploads, with long cache headers.
 */
@RestController
public class MediaController {

    public record Picture(@ApiNullable String url) {
    }

    public record MediaUpdated(String kind, Long id, @ApiNullable String url) {
    }

    private final ImageStore store;
    private final PersonRepository people;
    private final CharacterRepository characters;
    private final MediaUrls urls;
    private final EventLog events;

    public MediaController(ImageStore store, PersonRepository people, CharacterRepository characters, MediaUrls urls,
            EventLog events) {
        this.store = store;
        this.people = people;
        this.characters = characters;
        this.urls = urls;
        this.events = events;
    }

    @PostMapping(path = "/v1/media/person/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public Picture uploadPerson(@PathVariable Long id, @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal AuthUser user) {
        Person person = requireOwnPersonOrAdmin(id, user);
        String old = person.getPhotoPath();
        person.setPhotoPath(store.store(ImageStore.Folder.PEOPLE, id, bytes(file)));
        if (old != null && !old.equals(person.getPhotoPath())) store.delete(old);
        return changed("person", id, person.getPhotoPath(), user);
    }

    @DeleteMapping("/v1/media/person/{id}")
    @Transactional
    public Picture deletePerson(@PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        Person person = requireOwnPersonOrAdmin(id, user);
        store.delete(person.getPhotoPath());
        person.setPhotoPath(null);
        return changed("person", id, null, user);
    }

    @PostMapping(path = "/v1/media/character/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public Picture uploadCharacter(@PathVariable Long id, @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal AuthUser user) {
        requireAdmin(user);
        CharacterEntity hero = characters.findById(id).orElseThrow(() -> ApiException.notFound("Hero"));
        String old = hero.getImagePath();
        hero.setImagePath(store.store(ImageStore.Folder.CHARACTERS, id, bytes(file)));
        if (old != null && !old.equals(hero.getImagePath())) store.delete(old);
        return changed("character", id, hero.getImagePath(), user);
    }

    @DeleteMapping("/v1/media/character/{id}")
    @Transactional
    public Picture deleteCharacter(@PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        requireAdmin(user);
        CharacterEntity hero = characters.findById(id).orElseThrow(() -> ApiException.notFound("Hero"));
        store.delete(hero.getImagePath());
        hero.setImagePath(null);
        return changed("character", id, null, user);
    }

    private Person requireOwnPersonOrAdmin(Long personId, AuthUser user) {
        Person person = people.findById(personId).orElseThrow(() -> ApiException.notFound("Player"));
        if (!user.isAdmin() && !Objects.equals(user.personId(), personId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "You can only change your own photo.");
        }
        return person;
    }

    private static void requireAdmin(AuthUser user) {
        if (!user.isAdmin()) throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Only the admin can do that.");
    }

    private Picture changed(String kind, Long id, String path, AuthUser user) {
        String url = urls.upload(path);
        events.record(null, user.id(), "media.updated", new MediaUpdated(kind, id, url));
        return new Picture(url);
    }

    private static byte[] bytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
