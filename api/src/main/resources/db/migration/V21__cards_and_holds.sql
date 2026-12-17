-- Power cards (user decisions 2026-12-17, PLAN.md 3.9). Core: the deck per game, seeded from
-- seed/<game>/cards.csv at start (CardPoolSync); each card belongs to one title. What a card does in a
-- game is the game module's (phase 4).
create table cards (
  id           bigserial   primary key,
  game_id      text        not null references games(id),
  key          text        not null,
  name         text        not null,
  kind         text        not null check (kind in ('luck', 'rival', 'role', 'guard')),
  rarity       smallint    not null check (rarity between 1 and 4),
  title_id     bigint      not null references titles(id),
  cooldown     text        not null check (cooldown in ('tournament', 'season', 'week', 'final', 'title_fight')),
  description  text        not null,
  created_at   timestamptz not null,
  unique (game_id, key)
);

-- Who holds each card in a league, and since when. A hold ends (until) when someone else wins the card,
-- or when its holder leaves the league. tournament_id: where it was won (null: given at release).
create table card_holds (
  id             bigserial   primary key,
  league_id      bigint      not null references leagues(id),
  card_id        bigint      not null references cards(id),
  user_id        bigint      not null references users(id),
  tournament_id  bigint      references tournaments(id),
  since          timestamptz not null,
  until          timestamptz
);
create unique index card_holds_open on card_holds (league_id, card_id) where until is null;
create index card_holds_user on card_holds (league_id, user_id) where until is null;

-- The card on the line in a tournament, drawn when it is announced (null: none this time).
alter table tournaments add column card_on_line bigint references cards(id);
