-- Ranked numbers for the match screen (owner 2026-12-27: "rank my hand best to worst", "win rate on the
-- right", counters as "the hero avatar" with a number, like the game's own rank page). From Moonton's
-- ranked statistics over the last seven days, as the Rone Arena API relays them: each hero's win rate,
-- the five heroes that do best against it and the five it does best against. countered_by and
-- strong_against: "<Moonton hero id>:<edge>" pairs, comma-separated, best first; the edge is how far the
-- win rate moves in that matchup, as a fraction. These are 5v5 numbers; the app says so nowhere it shows them as 1v1.
create table mlbb_hero_stats (
  character_id   bigint       primary key references characters(id) on delete cascade,
  win_rate       numeric(6,5) not null check (win_rate between 0 and 1),
  countered_by   text         not null default '',
  strong_against text         not null default '',
  updated_at     timestamptz  not null
);
