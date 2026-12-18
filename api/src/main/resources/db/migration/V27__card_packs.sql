-- Packs (owner 2026-12-18): every tournament's power-up is its title's card. When it ends the champion
-- (one without a login: the runner-up) gets a pack for it and scratches it open. It's inside when someone
-- holds the card (it's taken from them), else by its rarity (Rarity.oneIn); otherwise a dud. Decided when
-- the pack is made, so scratching again changes nothing. Replaces the card on the line at announcement
-- (a tournament announced with one keeps that promise: its pack has the card).
create table card_packs (
  id             bigserial   primary key,
  league_id      bigint      not null references leagues(id),
  user_id        bigint      not null references users(id),
  tournament_id  bigint      not null unique references tournaments(id) on delete cascade,
  card_id        bigint      not null references cards(id),
  inside         boolean     not null,
  created_at     timestamptz not null,
  opened_at      timestamptz
);
create index card_packs_user on card_packs (league_id, user_id, opened_at);
