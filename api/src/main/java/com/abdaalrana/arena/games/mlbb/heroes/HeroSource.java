package com.abdaalrana.arena.games.mlbb.heroes;

import java.util.List;

/**
 * Where hero data comes from: Moonton's hero list, through the MLBB connector (milestone 11,
 * PLAN.md 11 step 2). Until that bean exists, "sync now" answers CONNECTOR_OFF.
 */
public interface HeroSource {

    /** Every hero Moonton lists: name, primary and second role, Moonton's id, portrait and 500 px painting URLs. */
    List<SourceHero> fetchAll();

    record SourceHero(String name, String primaryRole, String secondaryRole, String externalId, String portraitUrl, String artUrl) {
    }
}
