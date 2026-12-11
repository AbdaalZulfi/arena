-- V2 (milestone 4b, PLAN.md 5.1): a user is the player; the login is optional.
-- V1 is live on the VPS, so every step keeps existing data:
--   people + users(person_id)  ->  users(name, optional username/password)
--   person ids in game_accounts, league_members, matches  ->  user ids
-- Also drops upload columns (no uploads any more) and records when heroes were last synced.

-- 1. Users get a display name and an optional login.
alter table users add column name text;
alter table users alter column username drop not null;
alter table users alter column password_hash drop not null;
alter table users alter column role set default 'PLAYER';

update users u set name = p.name from people p where p.id = u.person_id;
update users set name = username where name is null;  -- a login that had no player

-- 2. Every person without a login becomes a user without a login.
insert into users (name, role, must_change_password, created_at, person_id)
select p.name, 'PLAYER', false, p.created_at, p.id
from people p
where not exists (select 1 from users u where u.person_id = p.id);

alter table users alter column name set not null;
alter table users add constraint users_name_key unique (name);
alter table users add constraint users_login_pair check ((username is null) = (password_hash is null));
alter table users add constraint users_admin_has_login check (role = 'PLAYER' or username is not null);

-- 3. Game accounts point at users (one per user per game).
alter table game_accounts add column user_id bigint references users(id);
update game_accounts g set user_id = u.id from users u where u.person_id = g.person_id;
alter table game_accounts alter column user_id set not null;
alter table game_accounts drop column person_id;  -- drops its FK and the (person_id, game_id) unique key
alter table game_accounts add constraint game_accounts_user_game_key unique (user_id, game_id);

-- 4. League members point at users.
alter table league_members add column user_id bigint references users(id);
update league_members m set user_id = u.id from users u where u.person_id = m.person_id;
alter table league_members alter column user_id set not null;
alter table league_members drop constraint league_members_pkey;
alter table league_members drop column person_id;
alter table league_members add primary key (league_id, user_id);

-- 5. Matches: person1/person2 -> player1/player2, winner -> user id.
alter table matches add column player1_id bigint references users(id);
alter table matches add column player2_id bigint references users(id);
update matches m set player1_id = u.id from users u where u.person_id = m.person1_id;
update matches m set player2_id = u.id from users u where u.person_id = m.person2_id;
alter table matches drop constraint matches_winner_id_fkey;
update matches m set winner_id = u.id from users u where u.person_id = m.winner_id;
alter table matches alter column player1_id set not null;
alter table matches alter column player2_id set not null;
alter table matches drop column person1_id;  -- also drops the two V1 checks that used it
alter table matches drop column person2_id;
alter table matches add constraint matches_winner_id_fkey foreign key (winner_id) references users(id);
alter table matches add constraint matches_players_differ check (player1_id <> player2_id);
alter table matches add constraint matches_winner_is_player check (winner_id in (player1_id, player2_id));

-- 6. People are gone.
alter table users drop column person_id;
drop table people;

-- 7. No uploads; heroes come from the connector's sync.
alter table characters drop column image_path;
alter table games add column characters_synced_at timestamptz;

-- 8. Wheel roles: the approved "Scorecard" design's colours and lucide icon names (PLAN.md 9.2).
--    Only rows still on the old defaults change; anything an admin customised is left alone.
update roles set color = '#D34247', icon = 'swords'        where name = 'Fighter'  and color = '#E4574A' and icon = 'sword';
update roles set color = '#935F35', icon = 'shield'        where name = 'Tank'     and color = '#B97A40' and icon = 'shield';
update roles set color = '#654FBE', icon = 'slice'         where name = 'Assassin' and color = '#9B5DE5' and icon = 'dagger';
update roles set color = '#2B71D7', icon = 'wand-sparkles' where name = 'Mage'     and color = '#4D8DF6' and icon = 'wand';
update roles set color = '#C53B92', icon = 'crosshair'     where name = 'Marksman' and color = '#E9B23B' and icon = 'target';
update roles set color = '#278552', icon = 'heart-plus'    where name = 'Support'  and color = '#3FBF8C' and icon = 'heart';
