-- Hero portraits live in our database (user decision 2026-12-11): the sync downloads each one
-- from Moonton once, and the app only ever asks our API for them. Bytes sit in their own table so
-- the hero list stays light; characters.portrait_at says one is stored.
create table character_portraits (
  character_id  bigint primary key references characters(id) on delete cascade,
  content_type  text        not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  bytes         bytea       not null check (octet_length(bytes) between 1 and 1048576),
  source_url    text        not null,
  fetched_at    timestamptz not null
);

alter table characters drop column cached_image_path;
alter table characters rename column cached_image_at to portrait_at;
