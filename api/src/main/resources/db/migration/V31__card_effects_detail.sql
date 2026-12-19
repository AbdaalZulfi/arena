-- A rule a card puts on a game inside the game itself (owner 2026-12-18: the battle spell cards): kind
-- must_take or cant_take, the player it binds, and here what they must or can't take (a battle spell's
-- name). The game module's own word: core doesn't know what it is.
alter table card_effects add column detail text;
