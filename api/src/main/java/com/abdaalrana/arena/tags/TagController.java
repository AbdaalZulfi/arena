package com.abdaalrana.arena.tags;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.abdaalrana.arena.auth.AuthUser;
import com.abdaalrana.arena.common.ApiException;
import com.abdaalrana.arena.leagues.LeagueReadService;
import com.abdaalrana.arena.leagues.ReadDtos.MemberDto;
import com.abdaalrana.arena.tags.TagDtos.TagDto;
import com.abdaalrana.arena.tags.TagDtos.WearTagRequest;

import jakarta.validation.Valid;

/** The tags of a league, and which one you wear after your name (PLAN.md 9.3e). */
@RestController
public class TagController {

    private final TagService tags;
    private final LeagueReadService reads;

    public TagController(TagService tags, LeagueReadService reads) {
        this.tags = tags;
        this.reads = reads;
    }

    @GetMapping("/v1/leagues/{leagueId}/tags")
    public List<TagDto> leagueTags(@PathVariable Long leagueId) {
        return tags.tags(leagueId);
    }

    @PutMapping("/v1/leagues/{leagueId}/me/tag")
    public MemberDto wearTag(@AuthenticationPrincipal AuthUser user, @PathVariable Long leagueId, @Valid @RequestBody WearTagRequest body) {
        tags.wear(leagueId, user.id(), body.key());
        return reads.members(leagueId).stream().filter(m -> m.userId().equals(user.id())).findFirst()
                .orElseThrow(() -> ApiException.notFound("Player"));
    }
}
