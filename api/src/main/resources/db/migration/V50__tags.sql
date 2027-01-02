-- Tags (owner 2027-01-02): a small emblem after your name, earned by playing. Who has earned which is always worked
-- out from the games and tournaments, never stored; only the one you wear is: null = automatic (the hardest you
-- have), 'none' = you took it off, or the tag's key.
alter table league_members add column tag text;
