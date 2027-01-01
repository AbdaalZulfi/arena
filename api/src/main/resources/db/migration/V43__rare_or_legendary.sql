-- Two rarities, and each belongs to the copy and not to the card (owner 2027-01-01): "you have a 50-50 chance",
-- a pack holds the rare one or the legendary one. 2: rare, 4: legendary (the levels cards.rarity used).
-- Whoever holds a card today has the rare one.
alter table card_holds add column rarity smallint not null default 2 check (rarity in (2, 4));

-- What a pack holds, decided when it is made. The ones not scratched yet get their fifty-fifty now.
alter table card_packs add column rarity smallint not null default 2 check (rarity in (2, 4));
update card_packs set rarity = case when random() < 0.5 then 4 else 2 end where opened_at is null;

-- The copy that was played, as everyone who sees the play sees it.
alter table card_plays add column rarity smallint not null default 2 check (rarity in (2, 4));

-- A card itself has no rarity any more: nothing reads or writes this. Kept so the version before this one still runs.
alter table cards alter column rarity set default 2;
