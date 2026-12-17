-- A fifth rarity, ghost (owner decision 2026-12-18: one class per card): the rarest card, Challenge,
-- its finish and its odds (1 in 10 on the line) come from its rarity, not its name.
alter table cards drop constraint cards_rarity_check;
alter table cards add constraint cards_rarity_check check (rarity between 1 and 5);
