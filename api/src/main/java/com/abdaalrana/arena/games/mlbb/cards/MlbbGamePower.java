package com.abdaalrana.arena.games.mlbb.cards;

import com.abdaalrana.arena.cards.power.GamePower;
import com.abdaalrana.arena.games.mlbb.MlbbModule;

/** A card played in an MLBB tournament game: it works on hands of heroes, picks and the game's role. */
public abstract class MlbbGamePower implements GamePower {

    @Override
    public String gameId() {
        return MlbbModule.GAME_ID;
    }
}
