package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.List;

/**
 * Where hero data comes from: Moonton's hero list, through the MLBB connector (milestone 11,
 * PLAN.md 11 step 2). Until that bean exists, "sync now" answers CONNECTOR_OFF.
 */
public interface HeroSource {

    /** The most skills kept for one hero: Beatrix, with four weapons, has 14 different ones. */
    int MAX_SKILLS = 16;

    /** Every hero Moonton lists: name, primary and second role, Moonton's id, portrait and 500 px painting URLs, and skills. */
    List<SourceHero> fetchAll();

    /** skills: in the game's own order, empty when the list carries none for this hero. */
    record SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl,
            List<SourceSkill> skills) {

        public SourceHero {
            skills = skills == null ? List.of() : List.copyOf(skills);
        }

        public SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl) {
            this(name, primaryRole, secondaryRole, externalId, portraitUrl, artUrl, List.of());
        }
    }

    /** One skill as the game words it: plain text (no markup), "" for a skill without a cooldown line, iconUrl null when it has none. */
    record SourceSkill(String name, String cooldown, String description, String iconUrl) {
    }
}
