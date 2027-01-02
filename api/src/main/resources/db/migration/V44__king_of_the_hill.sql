-- King of the Hill (owner 2027-01-01): everyone plays everyone once (stage qualifier) for who is king first, then
-- the king plays whoever is first in line, one game at a time (stage hill), until somebody has won three as king.
-- Who is king, the line and the wins are always worked out from the games played, never stored.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check
  check (format in ('round_robin', 'climb', 'double_elim', 'challenge', 'lucky_lives', 'king_of_the_hill'));

alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand', 'lives', 'podium', 'hill'));
