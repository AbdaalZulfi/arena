-- Tournament formats and their series (PLAN.md 3.9, user decision 2026-12-14). A series is first to
-- wins_needed between two players, in one round with one role. Wins and winners are not stored: they
-- come from the linked matches, so editing or deleting a match is always reflected.

alter table tournaments add column format text not null default 'round_robin'
  check (format in ('round_robin', 'climb'));
alter table tournaments alter column format drop default;

create table tournament_series (
  id             bigserial   primary key,
  tournament_id  bigint      not null references tournaments(id) on delete cascade,
  stage          text        not null check (stage in ('round_robin', 'qualifier', 'climb', 'decider')),
  round          int         not null check (round >= 1),
  slot           int         not null check (slot >= 1),
  role           text,
  -- Null until known (a ladder rung waits for the qualifier and the rung below).
  player1_id     bigint      references users(id),
  player2_id     bigint      references users(id),
  wins_needed    int         not null check (wins_needed between 1 and 5),
  head_start1    int         not null default 0 check (head_start1 >= 0),
  head_start2    int         not null default 0 check (head_start2 >= 0),
  unique (tournament_id, round, slot)
);

create table tournament_series_matches (
  series_id  bigint not null references tournament_series(id) on delete cascade,
  -- An undo hard-deletes the match; the link goes with it.
  match_id   bigint not null unique references matches(id) on delete cascade,
  primary key (series_id, match_id)
);
