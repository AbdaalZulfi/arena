-- The Climb is a new ladder (owner 2027-01-02): everyone starts on the ground, a win takes you a step up and a
-- loss a step down, and the higher you stand the fewer heroes you pick from. Its games have their own stage
-- (ladder); 'climb' stays for a Challenge's match and for the ladders played before this.
alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand', 'lives', 'podium', 'hill', 'ladder'));

-- The step a player stands on in The Climb (0 is the ground), as the recorded games leave it: written again after
-- every result. Null in every other type.
alter table tournament_entries add column step integer check (step is null or step between 0 and 5);
