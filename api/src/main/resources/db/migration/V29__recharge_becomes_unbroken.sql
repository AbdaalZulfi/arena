-- Recharge becomes Unbroken (owner 2026-12-18: he didn't want a card that recharges your other cards; a
-- card of yours that a defence stopped this tournament is ready again). The same card: its id, title and
-- holder stay; the seed gives it its new name, text and look at start.
update cards set key = 'unbroken' where key = 'recharge';
