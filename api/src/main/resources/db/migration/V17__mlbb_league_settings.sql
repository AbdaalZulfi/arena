-- An MLBB league's own settings, picked by the admin (user decision 2026-12-17). art_style is how the
-- match page shows the heroes' paintings: 'ink' (under a light screen of ink dots) or 'painting' (alone,
-- faded at its edges). No row: the defaults.
create table mlbb_league_settings (
    league_id bigint primary key references leagues (id) on delete cascade,
    art_style text not null default 'ink' check (art_style in ('ink', 'painting')),
    updated_at timestamptz not null
);
