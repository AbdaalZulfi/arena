-- Power cards played (user decisions 2026-12-17, PLAN.md 3.9): one row per card played, in a tournament
-- game or outside one (Recharge). effect: what it did (the card's own key; for Mirror, the card it
-- bounced). state: applied, blocked (a Ward stopped it; the card is spent) or cancelled (Freeze or
-- Mirror undid it). snapshot: the game's hands, picks and role before it, so it can be undone.
create table card_plays (
  id              bigserial   primary key,
  league_id       bigint      not null references leagues(id),
  card_id         bigint      not null references cards(id),
  user_id         bigint      not null references users(id),
  target_user_id  bigint      references users(id),
  tournament_id   bigint      references tournaments(id) on delete cascade,
  series_id       bigint      references tournament_series(id) on delete cascade,
  game            int,
  effect          text,
  state           text        not null check (state in ('applied', 'blocked', 'cancelled')),
  response_to     bigint      references card_plays(id),
  target_card_id  bigint      references cards(id),
  summary         text,
  snapshot        text,
  played_at       timestamptz not null
);
create index card_plays_game on card_plays (series_id, game);
create index card_plays_user on card_plays (league_id, user_id, card_id);

-- Fourth card and Rampage make a hand of four or five (Steal and Copycat can add one more).
alter table mlbb_hands drop constraint mlbb_hands_position_check;
alter table mlbb_hands add constraint mlbb_hands_position_check check (position between 1 and 8);
