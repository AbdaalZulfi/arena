package com.abdaalrana.arena.games.mlbb.roles;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import jakarta.validation.Valid;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.events.EventLog;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.RoleDto;
import com.abdaalrana.arena.games.mlbb.MlbbDtos.RoleInput;
import com.abdaalrana.arena.games.mlbb.MlbbModule;
import com.abdaalrana.arena.games.mlbb.matches.MatchRepository;
import com.abdaalrana.arena.leagues.LeagueAdminDtos.ListsUpdated;

/**
 * Admin replaces an MLBB league's wheel roles (PLAN.md 3.3). Missing roles become inactive.
 * Renaming a role renames it on past matches too, so per-role stats keep adding up.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class RolesController {

    private final MlbbModule module;
    private final LeagueRoleRepository roles;
    private final MatchRepository matches;
    private final EventLog events;

    public RolesController(MlbbModule module, LeagueRoleRepository roles, MatchRepository matches, EventLog events) {
        this.module = module;
        this.roles = roles;
        this.matches = matches;
        this.events = events;
    }

    @PutMapping("/v1/mlbb/leagues/{leagueId}/roles")
    @Transactional
    public List<RoleDto> replace(@PathVariable Long leagueId, @RequestBody List<@Valid RoleInput> input,
            @AuthenticationPrincipal AuthUser user) {
        module.requireLeague(leagueId);
        requireUniqueNames(input);
        List<LeagueRole> current = roles.findByLeagueIdOrderBySortOrderAsc(leagueId);
        Map<Long, LeagueRole> byId = current.stream().collect(Collectors.toMap(LeagueRole::getId, Function.identity()));
        Map<String, LeagueRole> byName = current.stream().collect(Collectors.toMap(LeagueRole::getName, Function.identity()));
        Set<Long> seen = new HashSet<>();
        for (RoleInput row : input) {
            String name = row.name().trim();
            LeagueRole role;
            if (row.id() != null) {
                role = byId.get(row.id());
                if (role == null) throw ApiException.badRequest("UNKNOWN_ROLE", "That role isn't in this league.");
                if (!role.getName().equals(name)) {
                    LeagueRole clash = byName.get(name);
                    if (clash != null && !clash.getId().equals(role.getId())) {
                        throw ApiException.conflict("DUPLICATE_ROLE", "There is already a role called " + name + ".");
                    }
                    matches.renameRole(leagueId, role.getName(), name);
                    byName.remove(role.getName());
                    role.setName(name);
                    byName.put(name, role);
                }
            } else {
                role = byName.get(name);
                if (role == null) {
                    role = roles.save(new LeagueRole(leagueId, name, row.sortOrder(), null, null));
                    byName.put(name, role);
                }
            }
            if (!seen.add(role.getId())) throw ApiException.badRequest("DUPLICATE_ROLE", name + " is in the list twice.");
            role.setSortOrder(row.sortOrder());
            role.setActive(row.active());
            role.setColor(row.color());
            role.setIcon(row.icon());
        }
        current.stream().filter(r -> !seen.contains(r.getId())).forEach(r -> r.setActive(false));
        roles.flush();
        events.record(leagueId, user.id(), "lists.updated", new ListsUpdated("roles"));
        return roles.findByLeagueIdOrderBySortOrderAsc(leagueId).stream().map(RoleDto::of).toList();
    }

    private static void requireUniqueNames(List<RoleInput> input) {
        if (input.isEmpty()) throw ApiException.badRequest("EMPTY_LIST", "The role list can't be empty.");
        Set<String> seen = new HashSet<>();
        for (RoleInput r : input) {
            if (!seen.add(r.name().trim().toLowerCase(Locale.ROOT))) {
                throw ApiException.badRequest("DUPLICATE_ROLE", r.name().trim() + " is in the list twice.");
            }
        }
    }
}
