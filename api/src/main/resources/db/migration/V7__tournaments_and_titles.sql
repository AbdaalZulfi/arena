-- Tournaments and titles (PLAN.md 3.9, user decisions 2026-12-13). Core tables: no game knowledge
-- beyond the title pool's game id. Rows in titles are only ever added (seeded from seed/<game>/titles.csv).

create table titles (
  id          bigserial   primary key,
  game_id     text        not null references games(id),
  name        text        not null,
  created_at  timestamptz not null default now(),
  unique (game_id, name)
);

create table tournaments (
  id                bigserial   primary key,
  league_id         bigint      not null references leagues(id),
  season_id         bigint      not null references seasons(id),
  title_id          bigint      not null references titles(id),
  -- Who held the title when it was announced (they defend it); null for a title nobody holds.
  defender_user_id  bigint      references users(id),
  status            text        not null default 'announced'
                                check (status in ('announced', 'live', 'finished', 'cancelled')),
  join_by           timestamptz not null,
  starts_at         timestamptz,
  champion_user_id  bigint      references users(id),
  created_by        bigint      not null references users(id),
  created_at        timestamptz not null,
  started_at        timestamptz,
  ended_at          timestamptz,
  check ((status = 'finished') = (champion_user_id is not null))
);
create index tournaments_league on tournaments (league_id, id desc);
-- At most one tournament per league that is still going.
create unique index tournaments_one_open on tournaments (league_id) where status in ('announced', 'live');

create table tournament_entries (
  tournament_id  bigint      not null references tournaments(id) on delete cascade,
  user_id        bigint      not null references users(id),
  joined_at      timestamptz not null,
  primary key (tournament_id, user_id)
);

-- Who holds which title in a league, and since when. A hold ends (until) when someone else wins the
-- title; a holder who wins it again adds a defence. Every hold is kept, so a title has a lineage.
create table title_holds (
  id              bigserial   primary key,
  league_id       bigint      not null references leagues(id),
  title_id        bigint      not null references titles(id),
  user_id         bigint      not null references users(id),
  tournament_id   bigint      not null references tournaments(id),
  since           timestamptz not null,
  until           timestamptz,
  defences        int         not null default 0 check (defences >= 0)
);
create unique index title_holds_current on title_holds (league_id, title_id) where until is null;
create index title_holds_league on title_holds (league_id, title_id, since);
