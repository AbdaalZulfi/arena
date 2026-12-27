package com.abdaalrana.arena.games.mlbb.guide;

import java.util.List;

/** Where the game's own words for items, battle spells and talents come from (PLAN.md 10). */
public interface GameTextSource {

    /** The longest name, stat line and description kept, and the most stat lines for one thing. */
    int MAX_NAME = 80;
    int MAX_STAT = 80;
    int MAX_STATS = 12;
    int MAX_TEXT = 4000;

    enum Kind {
        ITEM, SPELL, TALENT
    }

    /** One item, spell or talent as the game words it. stats: its stat lines ("+80 Extra Physical Attack"); none for spells and talents. */
    record SourceText(Kind kind, long id, String name, List<String> stats, String text) {
    }

    /** Everything the source lists, every kind. Throws when the source can't be read; never returns a partial list. */
    List<SourceText> fetchAll();
}
