-- Short title names (owner 2027-01-02): no title starts with "The", and a title in play is two words at most.
-- Renamed in place, so holds, tournaments and cards keep pointing at the same title. Without this the seed file's new
-- names would be added as new titles beside the old ones.
update titles set name = upper(substr(name, 5, 1)) || substr(name, 6) where game_id = 'mlbb' and name ~ '^The ';

update titles t set name = s.short
from (values
    ('Keeper of the Lord Pit', 'Lord Keeper'),
    ('First Blood Baron', 'Blood Baron'),
    ('Late Game Legend', 'Endgame Legend'),
    ('Grandmaster of Grudges', 'Grudge Master'),
    ('Battle Spell Belt', 'Spell Belt'),
    ('Blade of Despair', 'Despair Blade'),
    ('Holy Crystal Diadem', 'Holy Crystal'),
    ('Blood Wings Badge', 'Blood Wings'),
    ('Have a Nice Day', 'Nice Day'),
    ('Seven Sins Supreme', 'Original Sin'),
    ('Crown of Pride', 'Pride'),
    ('Crown of Greed', 'Greed'),
    ('Crown of Wrath', 'Wrath'),
    ('Crown of Envy', 'Envy'),
    ('Crown of Gluttony', 'Gluttony'),
    ('Crown of Lust', 'Lust')
) as s (long, short)
where t.game_id = 'mlbb' and t.name = s.long;
