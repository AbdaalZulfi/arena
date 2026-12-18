-- What each card play changed, one row per change (owner 2026-12-18: "a table of card effects ... a proper
-- data storage"): a hero that left or joined a hand, a role, a game wiped, a card recharged. Private: it
-- names heroes a blind card took, so nothing shows it to players. A play that's cancelled later (Freeze,
-- Redo) keeps its rows; read them with the play's state.
create table card_effects (
  id       bigserial primary key,
  play_id  bigint    not null references card_plays(id) on delete cascade,
  kind     text      not null,
  -- Whose hand, match or card it changed (null: both players').
  user_id  bigint    references users(id),
  -- The game module's own ids: no foreign key, core doesn't know its tables.
  hero_id  bigint,
  role     text,
  match_id bigint,
  card_id  bigint    references cards(id),
  amount   int
);
create index card_effects_play on card_effects (play_id);
create index card_effects_user on card_effects (user_id, kind);
