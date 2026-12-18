-- Challenge with a stake (owner 2026-12-18). A Challenge is a best of 5 with both titles on the line: the
-- holder's (title_id) and one of the challenger's (stake_title_id), picked by the holder. Until it's picked
-- the Challenge waits (announced); stake_due_at is when Arena draws one instead.
alter table tournaments add column stake_title_id bigint references titles(id);
alter table tournaments add column stake_due_at timestamptz;

-- A Challenge runs beside whatever is open: one tournament at a time, not counting Challenges.
drop index tournaments_one_open;
create unique index tournaments_one_open on tournaments (league_id) where status in ('announced', 'live') and format <> 'challenge';

-- The Challenge card is used up when it's played (it leaves its holder), so it has no cooldown to wait out.
alter table cards drop constraint cards_cooldown_check;
alter table cards add constraint cards_cooldown_check check (cooldown in ('tournament', 'season', 'week', 'final', 'title_fight', 'once'));
