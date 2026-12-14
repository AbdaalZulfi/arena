package com.abdaalrana.arena.releases;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.releases.AppReleases.AndroidAppDto;

/** Is this Android app current (signed in), and the admin's "announce this app" (PLAN.md 3.10). */
@RestController
public class AppReleaseController {

    public record AppAnnounceRequest(@NotBlank @Size(max = 100) @Pattern(regexp = "[A-Za-z0-9._-]+") String runtimeVersion) {
    }

    private final AppReleases releases;

    public AppReleaseController(AppReleases releases) {
        this.releases = releases;
    }

    @GetMapping("/v1/app/android")
    public AndroidAppDto android(@RequestParam @Size(max = 100) String runtime) {
        return releases.android(runtime);
    }

    @PostMapping("/v1/admin/app/android")
    @PreAuthorize("hasRole('ADMIN')")
    public AndroidAppDto announce(@Valid @RequestBody AppAnnounceRequest body, @AuthenticationPrincipal AuthUser user) {
        return releases.announce(body.runtimeVersion(), user);
    }
}
