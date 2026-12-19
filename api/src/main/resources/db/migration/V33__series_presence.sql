-- Who is at a tournament match right now (owner 2026-12-19: everyone can see where a match is being
-- played and watch it): its two players, while they have the match open. The app renews it while the
-- match is up; it lapses by itself at until.
create table tournament_series_presence (
  series_id  bigint      not null references tournament_series(id) on delete cascade,
  user_id    bigint      not null references users(id),
  until      timestamptz not null,
  primary key (series_id, user_id)
);
