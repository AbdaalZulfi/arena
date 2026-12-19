-- The battle spells' icons (owner 2026-12-18: the spell cards show each spell's own picture), kept like
-- hero portraits: downloaded once to our database from the configured addresses (MLBB_SPELL_ICONS), and
-- served to signed-in users only. Nothing of the game's art is in the repository.
create table mlbb_spell_icons (
  name          text primary key,
  content_type  text        not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  bytes         bytea       not null check (octet_length(bytes) between 1 and 1048576),
  source_url    text        not null,
  fetched_at    timestamptz not null
);
