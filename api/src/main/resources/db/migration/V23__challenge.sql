-- Challenge (PLAN.md 3.9, phase 5): a one-off best of 3 for a held title, played as a tournament of
-- its own format; never drawn when a tournament is announced.
alter table tournaments drop constraint tournaments_format_check;
alter table tournaments add constraint tournaments_format_check
  check (format in ('round_robin', 'climb', 'double_elim', 'challenge'));

-- A title lost to a Challenge (owner decision 2026-12-18): its old holder (user_id) gets one rematch
-- that season. card_id: the title's power card, if they held it then; it goes to the one who took the
-- title (holder_id) when the rematch is lost or the season ends without one, and stays if they win it
-- back. rematch_id: the rematch, once called. outcome: won_back, lost, season_ended, or void (the title
-- or the card moved on some other way).
create table title_rematches (
  id            bigserial   primary key,
  league_id     bigint      not null references leagues(id),
  title_id      bigint      not null references titles(id),
  challenge_id  bigint      not null references tournaments(id),
  season_id     bigint      not null references seasons(id),
  user_id       bigint      not null references users(id),
  holder_id     bigint      not null references users(id),
  card_id       bigint      references cards(id),
  rematch_id    bigint      references tournaments(id),
  created_at    timestamptz not null,
  settled_at    timestamptz,
  outcome       text        check (outcome in ('won_back', 'lost', 'season_ended', 'void'))
);
create unique index title_rematches_challenge on title_rematches (challenge_id);
create index title_rematches_open on title_rematches (league_id) where settled_at is null;
