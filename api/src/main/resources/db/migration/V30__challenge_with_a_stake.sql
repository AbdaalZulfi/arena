-- Challenge with a stake (owner 2026-12-18). A Challenge is a best of 5 with both titles on the line: the
-- holder's (title_id) and the challenger's (stake_title_id), which is the title the Challenge card belongs
-- to.
alter table tournaments add column stake_title_id bigint references titles(id);

-- A Challenge runs beside whatever is open: one tournament at a time, not counting Challenges.
drop index tournaments_one_open;
create unique index tournaments_one_open on tournaments (league_id) where status in ('announced', 'live') and format <> 'challenge';

-- The Challenge card is used up when it's played (it leaves its holder), so it has no cooldown to wait out.
alter table cards drop constraint cards_cooldown_check;
alter table cards add constraint cards_cooldown_check check (cooldown in ('tournament', 'season', 'week', 'final', 'title_fight', 'once'));
