-- The guide by items (owner 2026-12-25: what suits a hero, and what to buy when you face them). Two more
-- things come with Moonton's hero list and are stored by the hero sync, like the skills: the hero's
-- speciality words ("Charge", "Burst"; kept comma-separated, in the list's order) and its four ratings
-- out of 100. The app's rules read them: a hero the game calls a burst hero wants the kill in one
-- combo, a hero with high durability has a lot of health. Nothing of it is typed by us.
create table mlbb_hero_traits (
  character_id    bigint      primary key references characters(id) on delete cascade,
  specialities    text        not null default '',
  durability      smallint    check (durability between 0 and 100),
  offense         smallint    check (offense between 0 and 100),
  ability_effects smallint    check (ability_effects between 0 and 100),
  difficulty      smallint    check (difficulty between 0 and 100),
  updated_at      timestamptz not null
);
