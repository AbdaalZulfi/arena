package com.abdaalrana.arena.games.mlbb.guide;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import com.abdaalrana.arena.common.ApiNullable;

/** What the guide sends the app (owner 2026-12-24): every hero's skills and our catalogue of items, emblems and talents. */
public final class GuideDtos {

    private GuideDtos() {
    }

    /** What a catalogue entry is: an item, one of the seven emblems, or a talent of the first, second or main tier. */
    public enum GuideKind {
        ITEM, EMBLEM, TALENT_1, TALENT_2, TALENT_3
    }

    /**
     * A fact about an enemy that an item can answer, worked out by the app from the enemy's skills and traits.
     * MIXED: deals both magic and physical damage. MAGIC_BURST: magic, in one combo. MAGIC: magic, again and again.
     * BASIC: physical, with basic attacks. PHYSICAL: physical, with skills. HEAL: has a heal. BURST: wants the kill
     * in one combo. PHYSICAL_BURST: that combo is physical. TANK: has a lot of health.
     */
    public enum GuideFact {
        MIXED, MAGIC_BURST, MAGIC, BASIC, PHYSICAL, HEAL, BURST, PHYSICAL_BURST, TANK
    }

    /**
     * heroes: only those with skills stored. things, pairs and answers: the catalogue, in its own order.
     * spells: the battle spells in the game's words, by name; empty until the game texts have been fetched.
     */
    public record GuideDto(List<GuideHeroDto> heroes, List<GuideThingDto> things, List<GuidePairDto> pairs, List<GuideAnswerDto> answers,
            List<GuideSpellDto> spells) {
    }

    /** A battle spell as the game words it. */
    public record GuideSpellDto(String name, String text) {
    }

    /** A thing as the game itself words it: its stat lines ("+80 Extra Physical Attack") and what it does. */
    public record GuideGameTextDto(List<String> stats, String text) {
    }

    /**
     * heroId is the hero's id in the hero list (HeroDto.id). specialities: the game's own words for the hero
     * ("Charge", "Burst"), empty when unknown. durability: the game's rating out of 100, null when unknown.
     * relations: who the game says the hero is strong and weak against; empty when it says nothing.
     * winRate: the hero's ranked win rate over the last seven days, as a fraction; null until fetched.
     * counters: the heroes that do best against it and the ones it does best against, best first; empty until fetched.
     */
    public record GuideHeroDto(Long heroId, List<GuideSkillDto> skills, List<String> specialities, @ApiNullable Integer durability,
            List<GuideRelationDto> relations, @ApiNullable Double winRate, List<GuideCounterDto> counters) {
    }

    /** COUNTERED_BY: that hero does well against this one. STRONG: this hero does well against that one. */
    public enum GuideCounterKind {
        COUNTERED_BY, STRONG
    }

    /** One matchup from the ranked numbers: our id of the other hero, and how far the win rate moves, as a fraction. */
    public record GuideCounterDto(GuideCounterKind kind, Long heroId, double edge) {
    }

    /** STRONG: heroes this hero does well against. WEAK: heroes that counter it. */
    public enum GuideRelationKind {
        STRONG, WEAK
    }

    /** One list in the game's words: its sentence ("" when it has none) and our ids of the heroes it names, in its order. */
    public record GuideRelationDto(GuideRelationKind kind, String text, List<Long> heroIds) {
    }

    /**
     * One skill in the game's own words. slot: its place in the game's order (0 is the passive). cooldown: the
     * game's line ("CD: 8 Mana Cost: 70"), "" when it has none. iconAt: when its icon was stored, null without one.
     */
    public record GuideSkillDto(int slot, String name, String cooldown, String description, @ApiNullable Instant iconAt) {
    }

    /**
     * An item, emblem or talent. category and price: items only. text: one plain line on what it does. stats: what
     * it gives, by short code (ad, mp, hp, cdr, ...). iconAt: when its icon was stored, null without one.
     * game: the game's own words for it, matched by name; null until they have been fetched.
     * settled: stats where the game's published text says this number and ours was checked in the game's shop
     * and kept; empty for most.
     */
    public record GuideThingDto(String key, String name, GuideKind kind, @ApiNullable String category, @ApiNullable Integer price,
            String text, Map<String, Integer> stats, GuideTagsDto tags, @ApiNullable Instant iconAt, @ApiNullable GuideGameTextDto game,
            Map<String, Integer> settled) {
    }

    /**
     * How a thing works, for the app's matching rules; every field may be missing. The texts are the line shown
     * on a skill it powers: hit (set off by basic attacks), weave (the basic attack after a skill), open (the first
     * hit of a fight), skillHit (when a skill hits), magicHit (on magic damage), ult (the ultimate), all (any
     * damage), burst (what it needs to work at all), dead (why it does nothing in 1v1). heal: heals and shields
     * are that many percent bigger (healOnly: heals, not shields). fade: seconds its effect lasts. needsHeal: only
     * for heroes with a heal or shield. defence: a defensive pick. sameForAll: works the same on every hero.
     */
    public record GuideTagsDto(@ApiNullable String hit, @ApiNullable String weave, @ApiNullable String open, @ApiNullable String skillHit,
            @ApiNullable String magicHit, @ApiNullable String ult, @ApiNullable String all, @ApiNullable String burst, @ApiNullable String dead,
            @ApiNullable Integer heal, @ApiNullable Integer fade, @ApiNullable Boolean healOnly, @ApiNullable Boolean needsHeal,
            @ApiNullable Boolean defence, @ApiNullable Boolean sameForAll) {

        static final GuideTagsDto NONE = new GuideTagsDto(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
    }

    /**
     * What to buy against an enemy of whom the fact is true: thing is a catalogue key, why the one line shown
     * with it. The order in the list is the order to show and to choose in. only: it answers nothing but this
     * fact, so against an enemy without it the item is one to skip.
     */
    public record GuideAnswerDto(GuideFact fact, String thing, String why, boolean only) {
    }

    /** Two catalogue keys that go together (good) or shouldn't be bought together, and why. */
    public record GuidePairDto(String a, String b, boolean good, String why) {
    }
}
