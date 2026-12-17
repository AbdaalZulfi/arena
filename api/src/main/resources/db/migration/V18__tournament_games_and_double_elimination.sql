-- Every game of a series is its own round (user decision 2026-12-17): its own role, drawn when the game
-- before it is saved, and its own hands. Game 1's role stays on the series; games 2+ are here.
create table tournament_series_games (
  series_id  bigint not null references tournament_series(id) on delete cascade,
  game       int    not null check (game >= 2),
  role       text,
  primary key (series_id, game)
);

-- Hands and picks are per game now: game 1 for everything dealt before.
alter table mlbb_hands add column game int not null default 1 check (game >= 1);
alter table mlbb_hands drop constraint mlbb_hands_pkey;
alter table mlbb_hands add primary key (series_id, user_id, game, position);
alter table mlbb_hands drop constraint mlbb_hands_series_id_user_id_character_id_key;
alter table mlbb_hands add constraint mlbb_hands_series_id_user_id_game_character_id_key unique (series_id, user_id, game, character_id);

alter table mlbb_hand_picks add column game int not null default 1 check (game >= 1);
alter table mlbb_hand_picks drop constraint mlbb_hand_picks_pkey;
alter table mlbb_hand_picks add primary key (series_id, user_id, game);

-- Double elimination (user decision 2026-12-17, the M5 knockout scaled down): a group stage, then the
-- upper and lower brackets and the grand final.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check check (format in ('round_robin', 'climb', 'double_elim'));
alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand'));

-- The next tournament is announced by Arena itself a day after one ends (no person announced it), and
-- stays open to join until the admin starts it (user decision 2026-12-17: no entry deadline).
alter table tournaments alter column created_by drop not null;
alter table tournaments alter column join_by drop not null;

-- The Climb's final is best of 5 now (user decision 2026-12-17): live tournaments get it too, as long as
-- nobody has played their final yet.
update tournament_series ts set wins_needed = 3
where ts.stage = 'climb'
  and ts.round = (select max(x.round) from tournament_series x where x.tournament_id = ts.tournament_id and x.stage = 'climb')
  and exists (select 1 from tournaments t where t.id = ts.tournament_id and t.status = 'live')
  and not exists (select 1 from tournament_series_matches m where m.series_id = ts.id);
