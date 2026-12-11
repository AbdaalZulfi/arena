package com.abdaalrana.arena.users;

import org.springframework.security.core.annotation.AuthenticationPrincipal;

import com.abdaalrana.arena.auth.AuthUser;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.users.AdminUserDtos.AdminUser;
import com.abdaalrana.arena.users.AdminUserDtos.GiveLoginRequest;
import com.abdaalrana.arena.users.AdminUserDtos.LoginGiven;
import com.abdaalrana.arena.users.AdminUserDtos.TemporaryPassword;
import com.abdaalrana.arena.users.AdminUserDtos.UpdateUserRequest;

/** Admin only; enforced for /v1/admin/** in SecurityConfig. */
@RestController
@RequestMapping("/v1/admin/users")
public class AdminUserController {

    private final AdminUserService service;

    public AdminUserController(AdminUserService service) {
        this.service = service;
    }

    @GetMapping
    public List<AdminUser> list() {
        return service.list();
    }

    @PostMapping("/{id}/login")
    @ResponseStatus(HttpStatus.CREATED)
    public LoginGiven giveLogin(@PathVariable Long id, @Valid @RequestBody GiveLoginRequest body) {
        return service.giveLogin(id, body.username(), body.role());
    }

    @PatchMapping("/{id}")
    public AdminUser update(@AuthenticationPrincipal AuthUser actor, @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest body) {
        return service.update(id, body, actor.id());
    }

    @PostMapping("/{id}/reset-password")
    public TemporaryPassword resetPassword(@PathVariable Long id) {
        return new TemporaryPassword(service.resetPassword(id));
    }

    @DeleteMapping("/{id}/sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeSessions(@PathVariable Long id) {
        service.revokeSessions(id);
    }
}
