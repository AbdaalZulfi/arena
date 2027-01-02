-- Bounty (owner 2027-01-02): everyone plays everyone a few times over (stage bounty, a round at a time). Everyone is
-- worth 100 gold, and 100 more for every win in a row; whoever beats them collects it. Most gold wins. What everyone
-- is worth and has collected is always worked out from the games played, never stored.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check
  check (format in ('round_robin', 'climb', 'double_elim', 'challenge', 'lucky_lives', 'king_of_the_hill', 'bounty'));

alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand', 'lives', 'podium', 'hill', 'ladder', 'joust', 'bounty'));
