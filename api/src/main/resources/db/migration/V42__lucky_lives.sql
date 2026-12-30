-- Lucky Lives (Rauf's format, settled by the owner 2026-12-30): everyone is dealt lives, each round two play
-- one game while the others sit out, and every kill on you costs a life. lives: what a player was dealt
-- when it started; what's left is always counted from the recorded kills, never stored.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check
  check (format in ('round_robin', 'climb', 'double_elim', 'challenge', 'lucky_lives'));

alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand', 'lives', 'podium'));

alter table tournament_entries add column lives integer check (lives is null or lives > 0);
