-- Profile photos (user decision 2026-12-17: faces are your own photo, else your initials). The phone crops
-- and resizes; the server keeps one 512 px JPEG per user, re-encoded so nothing hidden in the file
-- (location, camera) survives. version goes up with every change, so phones fetch the new one.
create table user_photos (
  user_id     bigint      primary key references users(id) on delete cascade,
  version     int         not null,
  content     bytea       not null,
  updated_at  timestamptz not null
);

-- Title frames: every title has one ("ornament/colour", from seed/<game>/titles.csv), and a member wears
-- one title at a time in a league: null = automatic, 'champion', or 'title:<id>'.
alter table titles add column frame text;
alter table league_members add column wears text;
