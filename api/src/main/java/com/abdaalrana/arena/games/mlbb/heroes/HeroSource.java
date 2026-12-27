package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.List;

/**
 * Where hero data comes from: Moonton's hero list, through the MLBB connector (milestone 11,
 * PLAN.md 11 step 2). Until that bean exists, "sync now" answers CONNECTOR_OFF.
 */
public interface HeroSource {

    /** The most skills kept for one hero: Beatrix, with four weapons, has 14 different ones. */
    int MAX_SKILLS = 16;

    /** The most speciality words kept for one hero (the game gives two). */
    int MAX_SPECIALITIES = 8;

    /** The most heroes kept in one "strong against" or "weak against" list, and the longest sentence. */
    int MAX_RELATED = 8;
    int MAX_RELATION_TEXT = 400;

    /** The longest speciality word kept. */
    int MAX_SPECIALITY_LENGTH = 40;

    /** Every hero Moonton lists: name, primary and second role, Moonton's id, portrait and 500 px painting URLs, skills and traits. */
    List<SourceHero> fetchAll();

    /**
     * skills: in the game's own order, empty when the list carries none for this hero. traits: NONE when it
     * carries none. relations: who the hero is strong and weak against, empty when the list says nothing.
     */
    record SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl,
            List<SourceSkill> skills, SourceTraits traits, List<SourceRelation> relations) {

        public SourceHero {
            skills = skills == null ? List.of() : List.copyOf(skills);
            traits = traits == null ? SourceTraits.NONE : traits;
            relations = relations == null ? List.of() : List.copyOf(relations);
        }

        public SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl,
                List<SourceSkill> skills, SourceTraits traits) {
            this(name, primaryRole, secondaryRole, externalId, portraitUrl, artUrl, skills, traits, List.of());
        }

        public SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl,
                List<SourceSkill> skills) {
            this(name, primaryRole, secondaryRole, externalId, portraitUrl, artUrl, skills, SourceTraits.NONE);
        }

        public SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl) {
            this(name, primaryRole, secondaryRole, externalId, portraitUrl, artUrl, List.of(), SourceTraits.NONE);
        }
    }

    enum RelationKind {
        STRONG, WEAK
    }

    /** Heroes this hero is strong or weak against: the game's sentence (plain text) and its own ids for them, in its order. */
    record SourceRelation(RelationKind kind, String text, List<String> targetIds) {

        public SourceRelation {
            targetIds = targetIds == null ? List.of() : List.copyOf(targetIds);
        }
    }

    /** One skill as the game words it: plain text (no markup), "" for a skill without a cooldown line, iconUrl null when it has none. */
    record SourceSkill(String name, String cooldown, String description, String iconUrl) {
    }

    /**
     * What the game says a hero is like: its speciality words in the list's order ("Charge", "Burst"), and its
     * four ratings out of 100, each null when the list has none or an odd one.
     */
    record SourceTraits(List<String> specialities, Integer durability, Integer offense, Integer abilityEffects, Integer difficulty) {

        public static final SourceTraits NONE = new SourceTraits(List.of(), null, null, null, null);

        public SourceTraits {
            specialities = specialities == null ? List.of() : List.copyOf(specialities);
        }

        /** True when the list carried nothing for the hero. */
        public boolean isEmpty() {
            return specialities.isEmpty() && durability == null && offense == null && abilityEffects == null && difficulty == null;
        }
    }
}
