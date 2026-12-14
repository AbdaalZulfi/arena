-- MLBB tournament heroes (PLAN.md milestone 15, slice 2b, user decision 2026-12-14): heroes the admin
-- banned for a tournament, each player's hand of 3 heroes for a series, and the hero they locked.

create table mlbb_tournament_bans (
  tournament_id  bigint not null references tournaments(id) on delete cascade,
  character_id   bigint not null references characters(id),
  primary key (tournament_id, character_id)
);

create table mlbb_hands (
  series_id     bigint   not null references tournament_series(id) on delete cascade,
  user_id       bigint   not null references users(id),
  position      smallint not null check (position between 1 and 3),
  character_id  bigint   not null references characters(id),
  primary key (series_id, user_id, position),
  unique (series_id, user_id, character_id)
);

create table mlbb_hand_picks (
  series_id     bigint      not null references tournament_series(id) on delete cascade,
  user_id       bigint      not null references users(id),
  character_id  bigint      not null references characters(id),
  locked_at     timestamptz not null,
  primary key (series_id, user_id)
);
