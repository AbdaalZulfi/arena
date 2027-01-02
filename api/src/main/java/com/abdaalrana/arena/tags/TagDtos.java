package com.abdaalrana.arena.tags;

import java.util.List;

import com.abdaalrana.arena.common.ApiNullable;

public final class TagDtos {

    private TagDtos() {
    }

    /** How far a player has got, never more than the tag needs. */
    public record TagBestDto(Long userId, int best) {
    }

    /** A tag and everyone's best. rarity: mythic, legendary, epic, rare or common. The app has each key's emblem. */
    public record TagDto(String key, String name, String rarity, String how, int need, List<TagBestDto> bests) {
    }

    /** The tag to wear, one you have earned; null takes yours off. */
    public record WearTagRequest(@ApiNullable String key) {
    }
}
