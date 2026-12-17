package com.abdaalrana.arena.users.photos;

import java.io.IOException;
import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MultipartFile;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;

/**
 * Profile photos (PLAN.md 9.3d). A player sets or removes their own; the admin can for anyone, which is
 * how a player without a login gets one. Served to signed-in users only, like hero portraits; guests
 * see initials.
 */
@RestController
public class PhotoController {

    public record PhotoDto(Long userId, @com.abdaalrana.arena.common.ApiNullable Integer version) {
    }

    private final PhotoService photos;

    public PhotoController(PhotoService photos) {
        this.photos = photos;
    }

    @PutMapping(path = "/v1/me/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PhotoDto setMine(@AuthenticationPrincipal AuthUser user, @RequestParam("file") MultipartFile file) throws IOException {
        return new PhotoDto(user.id(), photos.set(user.id(), file.getBytes(), user.id()));
    }

    @DeleteMapping("/v1/me/photo")
    public PhotoDto clearMine(@AuthenticationPrincipal AuthUser user) {
        photos.clear(user.id(), user.id());
        return new PhotoDto(user.id(), null);
    }

    @PutMapping(path = "/v1/admin/users/{userId}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public PhotoDto set(@AuthenticationPrincipal AuthUser user, @PathVariable Long userId, @RequestParam("file") MultipartFile file)
            throws IOException {
        return new PhotoDto(userId, photos.set(userId, file.getBytes(), user.id()));
    }

    @DeleteMapping("/v1/admin/users/{userId}/photo")
    @PreAuthorize("hasRole('ADMIN')")
    public PhotoDto clear(@AuthenticationPrincipal AuthUser user, @PathVariable Long userId) {
        photos.clear(userId, user.id());
        return new PhotoDto(userId, null);
    }

    /** v (ignored): the version the app asks for, so a new photo is a new URL. */
    @GetMapping(path = "/v1/photos/{userId}", produces = MediaType.IMAGE_JPEG_VALUE)
    public ResponseEntity<byte[]> get(@PathVariable Long userId, @RequestParam(name = "v", required = false) Integer v,
            WebRequest request) {
        int version = photos.version(userId).orElseThrow(() -> ApiException.notFound("Photo"));
        String etag = "\"v" + version + "\"";
        if (request.checkNotModified(etag)) return null;
        PhotoService.Photo photo = photos.photo(userId).orElseThrow(() -> ApiException.notFound("Photo"));
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate().immutable())
                .eTag("\"v" + photo.version() + "\"")
                .body(photo.content());
    }
}
