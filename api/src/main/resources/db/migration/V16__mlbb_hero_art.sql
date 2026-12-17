-- Each hero's 500 px painting (user decision 2026-12-17: the big picture, faded at its edges, on the
-- match page, rivalries and History), stored like the portrait (PLAN.md 10): downloaded once from
-- Moonton's hero list, served only by our API to signed-in users.
alter table characters
    add column remote_art_url text,
    add column art_at timestamptz;

create table character_art (
    character_id bigint primary key references characters (id) on delete cascade,
    content_type text not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
    bytes bytea not null check (octet_length(bytes) between 1 and 1048576),
    source_url text not null,
    fetched_at timestamptz not null
);
