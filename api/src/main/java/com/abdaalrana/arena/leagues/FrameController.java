package com.abdaalrana.arena.leagues;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

/** Which title you wear in a league: its frame goes around your face (PLAN.md 9.3d). */
@RestController
public class FrameController {

    /** wears: auto, champion (last season's champion only) or title (titleId: one you hold now). */
    public record WearRequest(@NotBlank String wears, @ApiNullable Long titleId) {
    }

    private final FrameService frames;
    private final LeagueReadService reads;

    public FrameController(FrameService frames, LeagueReadService reads) {
        this.frames = frames;
        this.reads = reads;
    }

    @PutMapping("/v1/leagues/{leagueId}/me/wears")
    public MemberDto wear(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @Valid @RequestBody WearRequest body) {
        frames.wear(leagueId, user.id(), body.wears(), body.titleId());
        return reads.members(leagueId).stream().filter(m -> m.userId().equals(user.id())).findFirst()
                .orElseThrow(() -> ApiException.notFound("Player"));
    }
}
