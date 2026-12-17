-- "{name} is choosing a card" (PLAN.md 3.9, phase 4's last piece): a player has their cards open in a
-- tournament game. The app renews it while they look; it lapses by itself at until.
create table card_browsing (
  series_id  bigint      not null references tournament_series(id) on delete cascade,
  user_id    bigint      not null references users(id),
  until      timestamptz not null,
  primary key (series_id, user_id)
);
