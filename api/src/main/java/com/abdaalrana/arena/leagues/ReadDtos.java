package com.abdaalrana.arena.leagues;

import java.time.Instant;
import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;
import com.abdaalrana.arena.games.GamesController.GameDto;

/** Read models for the public endpoints (PLAN.md 6.2). */
public final class ReadDtos {

    private ReadDtos() {
    }

    public record LeagueDto(Long id, String name, String gameId) {
    }

    public record SeasonDto(Long id, String name, boolean current, Instant startedAt, @ApiNullable Instant endedAt) {
    }

    public record MemberDto(Long personId, String name, @ApiNullable String photoUrl, int sortOrder, boolean active) {
    }

    public record RoleDto(Long id, String name, int sortOrder, boolean active, @ApiNullable String color,
            @ApiNullable String icon) {
    }

    /** imageUrl is our own upload; hasPortrait says a cached official portrait exists (signed-in only). */
    public record CharacterDto(Long id, String name, String primaryRole, @ApiNullable String imageUrl,
            boolean hasPortrait, boolean active) {
    }

    /** role and heroes can be null for imported matches (PLAN.md 3.5). */
    public record MatchDto(Long id, int matchNo, @ApiNullable String role, Long person1Id,
            @ApiNullable Long character1Id, Long person2Id, @ApiNullable Long character2Id, Long winnerId, int score1,
            int score2, @ApiNullable String externalRef, String source, Instant createdAt) {
    }

    public record GameAccountDto(String gameId, @ApiNullable String displayName, @ApiNullable String rank,
            @ApiNullable String avatarUrl, String status) {
    }

    public record PersonDto(Long id, String name, @ApiNullable String photoUrl, List<GameAccountDto> gameAccounts) {
    }

    /** Everything one league needs in one call. season is null only if a league somehow has no current season. */
    public record BootstrapDto(LeagueDto league, GameDto game, @ApiNullable SeasonDto season, List<SeasonDto> seasons,
            List<MemberDto> members, List<RoleDto> roles, List<CharacterDto> characters, List<MatchDto> matches,
            long version) {
    }
}
