-- The game's own words for items, battle spells and talents (owner 2026-12-27: "we need to make our database
-- more up to date"). Our item list is typed by hand and had gone wrong (Concentrated Energy without its
-- lifesteal); a weekly sync now stores what the game says, the guide shows it, and the app compares its
-- numbers with ours. stats: the game's stat lines ("+80 Extra Physical Attack"), one per line. Nothing of
-- it is typed by us, and none of it is in the repository.
create table mlbb_game_texts (
  kind        text        not null check (kind in ('ITEM', 'SPELL', 'TALENT')),
  external_id bigint      not null,
  name        text        not null check (length(name) between 1 and 80),
  stats       text        not null default '',
  description text        not null default '',
  updated_at  timestamptz not null,
  primary key (kind, external_id)
);
