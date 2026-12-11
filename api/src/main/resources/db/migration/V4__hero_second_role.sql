-- A hero can have two roles (user decision 2026-12-11; Moonton lists e.g. Esmeralda as Tank and
-- Mage). The picker offers a hero in a round of either role; colours follow the primary role.
alter table characters add column secondary_role text check (secondary_role is null or length(secondary_role) between 1 and 24);
