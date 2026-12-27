-- The seven emblem sets join the game's own words (owner 2026-12-27: "we need to sync them"): their stat
-- lines, so the app can compare them with ours like the items'.
alter table mlbb_game_texts drop constraint mlbb_game_texts_kind_check;
alter table mlbb_game_texts add constraint mlbb_game_texts_kind_check check (kind in ('ITEM', 'SPELL', 'TALENT', 'EMBLEM'));
