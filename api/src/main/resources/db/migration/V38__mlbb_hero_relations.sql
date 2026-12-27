-- Counter picks (owner 2026-12-27: "build the counter picks row from Moonton's hero data"). Moonton's hero
-- list says, for each hero, which heroes it is strong against and which it is weak against, with one
-- sentence why. The hero sync stores them like skills and traits. targets: Moonton's own hero ids,
-- comma-separated, in the list's order; they are turned into our heroes when read, so a hero the list
-- names before we have it does no harm.
create table mlbb_hero_relations (
  character_id bigint      not null references characters(id) on delete cascade,
  kind         text        not null check (kind in ('STRONG', 'WEAK')),
  description  text        not null default '',
  targets      text        not null default '',
  updated_at   timestamptz not null,
  primary key (character_id, kind)
);
