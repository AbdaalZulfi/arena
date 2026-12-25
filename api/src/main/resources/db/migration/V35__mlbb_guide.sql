-- The guide (owner 2026-12-24: hero pages, items and emblems that teach what fits whom). Each hero's
-- skills come with Moonton's hero list, like the portrait: the text is stored here by the hero sync and
-- each skill's icon is downloaded once (icon_source_url is the address the stored bytes came from, so a
-- changed icon_url is fetched again and a failed download keeps the old picture). Items and talents are
-- our own catalogue (resources/mlbb/guide.json); only their icons are stored, like the battle spells'
-- (MLBB_GUIDE_ICONS). Nothing of the game's art or text is in the repository; all of it is served to
-- signed-in users only.
create table mlbb_hero_skills (
  character_id      bigint      not null references characters(id) on delete cascade,
  slot              smallint    not null check (slot between 0 and 15),
  name              text        not null,
  cooldown          text        not null default '',
  description       text        not null,
  icon_url          text,
  icon_source_url   text,
  icon_content_type text        check (icon_content_type in ('image/png', 'image/jpeg', 'image/webp')),
  icon_bytes        bytea       check (octet_length(icon_bytes) between 1 and 1048576),
  icon_fetched_at   timestamptz,
  updated_at        timestamptz not null,
  primary key (character_id, slot),
  -- A stored icon is whole: its bytes, type, time and where it came from, or none of them.
  check ((icon_bytes is null) = (icon_content_type is null)
     and (icon_bytes is null) = (icon_fetched_at is null)
     and (icon_bytes is null) = (icon_source_url is null))
);

create table mlbb_guide_icons (
  name          text primary key,
  content_type  text        not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  bytes         bytea       not null check (octet_length(bytes) between 1 and 1048576),
  source_url    text        not null,
  fetched_at    timestamptz not null
);
