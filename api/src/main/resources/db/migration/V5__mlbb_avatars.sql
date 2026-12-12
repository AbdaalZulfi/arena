-- A player's chosen hero face (user decision 2026-12-12): their avatar on Settings and their face in
-- Stats, for everyone. No row means automatic: the hero they've won with most (stats.ts faceHero).
create table mlbb_avatars (
  user_id       bigint      primary key references users(id) on delete cascade,
  character_id  bigint      not null references characters(id) on delete cascade,
  updated_at    timestamptz not null
);
