-- Marksman becomes gold (user decision 2026-12-12: "marksmen go gold lane"). A deep gold, #A97C0F,
-- darker and more olive than the winner's amber (#FBBF24), so a winner still reads as the only
-- bright amber; white text on it stays readable. Only roles still on the default pink change.
update roles set color = '#A97C0F' where name = 'Marksman' and color = '#C53B92';

-- Tell open apps their role list changed (they refresh on the new event).
insert into events_log (league_id, actor_user_id, kind, payload)
select distinct league_id, null::bigint, 'lists.updated', '{"list":"roles"}'::jsonb
from roles where name = 'Marksman' and color = '#A97C0F';
