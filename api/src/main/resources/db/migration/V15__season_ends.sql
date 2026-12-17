-- V15 (PLAN.md 3.6): seasons that end by themselves. ends_at: when the current season closes and the
-- next one starts; null = no end set. end_notice_at: when the heads-up went out. champion_user_id: who
-- finished first when it closed (stored, so it never changes with a later rule).
alter table seasons add column ends_at timestamptz;
alter table seasons add column end_notice_at timestamptz;
alter table seasons add column champion_user_id bigint references users(id);

-- Arena runs two seasons to each of Mobile Legends' (about 13 weeks, changing around 08:00 UTC). A season
-- that began before the game's Season 43 (2026-12-16) belongs to its Season 42 and ends with it: as soon
-- as no tournament is live (user decision 2026-12-16). Any other runs to the middle of Season 43.
update seasons s
set ends_at = case when s.started_at < timestamptz '2026-12-16 08:00:00+00' then timestamptz '2026-12-16 08:00:00+00'
                   else timestamptz '2027-01-31 08:00:00+00' end
from leagues l where l.id = s.league_id and l.game_id = 'mlbb' and s.is_current;
