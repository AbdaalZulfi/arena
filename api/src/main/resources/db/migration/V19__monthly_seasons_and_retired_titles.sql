-- Seasons are calendar months in the league's time zone (user decision 2026-12-17): the live Season 2,
-- which followed the game's cycle to 31 January 08:00 UTC, ends at midnight starting 1 February in
-- Riyadh instead. Only that row: any other end stays as it is.
update seasons set ends_at = '2027-01-31 21:00:00+00'
where is_current and ends_at = '2027-01-31 08:00:00+00';

-- Titles that make no sense to play for are retired (seed/<game>/titles.csv, column "retired"): never
-- drawn again, still shown in history. A title that is held or was played for is never retired.
alter table titles add column retired_at timestamptz;
