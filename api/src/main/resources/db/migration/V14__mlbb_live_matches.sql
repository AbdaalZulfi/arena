-- Playing now (user request 2026-12-16): a match from Start until it's saved or left, shown to everyone
-- on Play. One per phone (who started it); a player is in one at a time. Rows older than an hour are
-- ignored: a phone that died mid-match doesn't leave it up forever.
create table mlbb_live_matches (
  league_id           bigint      not null references leagues(id),
  started_by_user_id  bigint      not null references users(id),
  role                text        not null,
  player1_id          bigint      not null references users(id),
  character1_id       bigint      not null references characters(id),
  player2_id          bigint      not null references users(id),
  character2_id       bigint      not null references characters(id),
  series_id           bigint      references tournament_series(id) on delete cascade,
  started_at          timestamptz not null,
  primary key (league_id, started_by_user_id)
);
