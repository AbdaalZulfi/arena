-- A card played on the other player waits for their answer before it acts (owner 2026-12-18): it is
-- 'pending' until they let it go, lock in their hero, or answer it. A card that asks for a choice (a
-- face-down hero, a role) asks once it's through: 'choosing' until whoever played it has chosen. A choice
-- sent with the play is kept in `request` until then.
alter table card_plays drop constraint card_plays_state_check;
alter table card_plays add constraint card_plays_state_check check (state in ('applied', 'blocked', 'cancelled', 'pending', 'choosing'));
alter table card_plays add column request text;
