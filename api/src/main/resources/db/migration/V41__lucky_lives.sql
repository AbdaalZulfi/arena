-- Lucky Lives (PLAN.md 3.11, approved 2026-12-30): a last-player-standing format where each player's
-- lives are drawn from a pool and carried as a running total across the whole tournament.
-- New format and stages: the existing values are kept, so old tournaments stay valid.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check
  check (format in ('round_robin', 'climb', 'double_elim', 'challenge', 'lucky_lives'));

alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand',
                   'lucky', 'podium'));

-- One row per player in a Lucky Lives tournament.
--   drawn: the starting total dealt from the pool (LUCKY_LIVES_POOL_MIN..MAX); a number leaves the pool once dealt.
--   lives: the running total for the whole tournament. Public to everyone. A player is out at zero.
--   eliminated_round: the round they ran out in; null while still in.
create table tournament_lives (
  tournament_id     bigint not null references tournaments(id) on delete cascade,
  user_id           bigint not null references users(id),
  drawn             int    not null check (drawn between 1 and 99),
  lives             int    not null check (lives >= 0),
  eliminated_round  int    check (eliminated_round >= 1),
  primary key (tournament_id, user_id)
);
