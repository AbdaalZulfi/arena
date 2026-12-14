package com.abdaalrana.arena.notifications;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;

/** Where the signed-in user gets push (PLAN.md 3.10): their Android app, or browsers. */
@RestController
public class PushController {

    /** inApp: the user's Android app has push on (checked in within 30 days), so browsers get none. */
    public record PushStatusDto(boolean inApp) {
    }

    /** The Android app checks in at start and when its switch changes: on = its push is on. */
    public record AppPushRequest(@NotNull Boolean on) {
    }

    private final Notifier notifier;

    public PushController(Notifier notifier) {
        this.notifier = notifier;
    }

    @GetMapping("/v1/me/push")
    public PushStatusDto status(@AuthenticationPrincipal AuthUser user) {
        return new PushStatusDto(notifier.inApp(user.id()));
    }

    @PutMapping("/v1/me/push/app")
    public PushStatusDto app(@Valid @RequestBody AppPushRequest body, @AuthenticationPrincipal AuthUser user) {
        notifier.setApp(user.id(), body.on());
        return new PushStatusDto(notifier.inApp(user.id()));
    }
}
