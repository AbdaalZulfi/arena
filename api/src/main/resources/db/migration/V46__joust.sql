-- Round robin is The Joust now (owner 2027-01-02): in its last round everyone has one Charge. You call it on one of
-- your games before you see your heroes, and whoever wins that game takes a win from the loser too. The last
-- round's games have their own stage (joust), which also tells them from a round robin played before this.
alter table tournament_series drop constraint tournament_series_stage_check;
alter table tournament_series add constraint tournament_series_stage_check
  check (stage in ('round_robin', 'qualifier', 'climb', 'decider', 'group', 'upper', 'lower', 'grand', 'lives', 'podium', 'hill', 'ladder', 'joust'));

-- What a player did first on a game of the last round: called their Charge, or looked at their heroes (then it's too late to).
create table tournament_charges (
  series_id bigint not null references tournament_series (id) on delete cascade,
  user_id bigint not null references users (id),
  charged boolean not null,
  at timestamptz not null,
  primary key (series_id, user_id)
);
-- One Charge a game.
create unique index tournament_charges_one_a_game on tournament_charges (series_id) where charged;

-- Take the horse: who wins a charged game has the loser's hero as an extra one in their next game, and only there.
create table mlbb_horses (
  series_id bigint not null references tournament_series (id) on delete cascade,
  user_id bigint not null references users (id),
  character_id bigint not null references characters (id),
  primary key (series_id, user_id)
);
