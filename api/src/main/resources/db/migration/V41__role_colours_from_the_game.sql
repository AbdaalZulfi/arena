-- The roles take the game's own colours (owner decision 2026-12-30, on Rauf's proposal). Only a role still on
-- the default it was created with changes; a colour a league chose for itself is left alone.
update roles r set color = v.new_color
from (values
    ('Fighter',  '#D34247', '#E8232E'),
    ('Tank',     '#935F35', '#A87040'),
    ('Assassin', '#654FBE', '#B07CFF'),
    ('Mage',     '#2B71D7', '#3DE0FF'),
    ('Marksman', '#A97C0F', '#E8B73D'),
    ('Support',  '#278552', '#00FFA5')
) as v(name, old_color, new_color)
where r.name = v.name and upper(r.color) = v.old_color;

-- Tell open apps their role list changed (they refresh on the new event).
insert into events_log (league_id, actor_user_id, kind, payload)
select distinct r.league_id, null::bigint, 'lists.updated', '{"list":"roles"}'::jsonb
from roles r
where (r.name, r.color) in (('Fighter', '#E8232E'), ('Tank', '#A87040'), ('Assassin', '#B07CFF'),
                            ('Mage', '#3DE0FF'), ('Marksman', '#E8B73D'), ('Support', '#00FFA5'));
