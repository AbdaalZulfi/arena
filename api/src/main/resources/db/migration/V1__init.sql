-- Arena schema v1 (PLAN.md section 5). All timestamps are timestamptz, written in UTC.

create table games (
  id          text primary key,                 -- 'mlbb'
  name        text not null,
  active      boolean not null default true
);

create table people (                            -- friends, global across games and leagues
  id          bigserial primary key,
  name        text not null unique,
  photo_path  text,
  created_at  timestamptz not null default now()
);

create table users (                             -- Arena logins
  id                   bigserial primary key,
  username             text not null unique check (username = lower(username)),  -- stored lowercase
  password_hash        text not null,            -- argon2id
  role                 text not null check (role in ('ADMIN','PLAYER')),
  person_id            bigint unique references people(id),
  must_change_password boolean not null default true,
  disabled_at          timestamptz,
  created_at           timestamptz not null default now(),
  last_login_at        timestamptz
);

create table refresh_tokens (                    -- one row per issued refresh token; rotated on use
  id           bigserial primary key,
  user_id      bigint not null references users(id),
  family_id    uuid not null,                    -- one family per sign-in on a device
  token_hash   bytea not null unique,            -- SHA-256 of the opaque token
  device_name  text,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz,                      -- set when rotated; reuse revokes the family
  revoked_at   timestamptz
);
create index refresh_tokens_user_active on refresh_tokens (user_id) where revoked_at is null;
create index refresh_tokens_family on refresh_tokens (family_id);

create table game_accounts (                     -- a person's linked account in one game
  id                  bigserial primary key,
  person_id           bigint not null references people(id),
  game_id             text   not null references games(id),
  external_id         text   not null,           -- MLBB: "roleId:zoneId"
  display_name        text,
  rank                text,
  avatar_url          text,
  session_enc         bytea,                     -- AES-256-GCM; never sent to the app
  session_expires_at  timestamptz,
  status              text not null default 'linked' check (status in ('linked','needs_relink','unlinked')),
  linked_at           timestamptz not null default now(),
  last_used_at        timestamptz,
  unique (person_id, game_id),
  unique (game_id, external_id)
);

create table leagues (
  id          bigserial primary key,
  game_id     text not null references games(id),
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (game_id, name)
);

create table league_members (
  league_id   bigint not null references leagues(id),
  person_id   bigint not null references people(id),
  sort_order  int    not null default 0,
  active      boolean not null default true,
  primary key (league_id, person_id)
);

create table roles (
  id          bigserial primary key,
  league_id   bigint not null references leagues(id),
  name        text   not null,
  sort_order  int    not null default 0,
  active      boolean not null default true,
  color       text,
  icon        text,
  unique (league_id, name)
);

create table characters (
  id                 bigserial primary key,
  game_id            text not null references games(id),
  name               text not null,
  primary_role       text not null,
  external_id        text,
  image_path         text,
  remote_image_url   text,
  cached_image_path  text,
  cached_image_at    timestamptz,
  active             boolean not null default true,
  unique (game_id, name),
  unique (game_id, external_id)
);

create table seasons (
  id          bigserial primary key,
  league_id   bigint not null references leagues(id),
  name        text   not null,
  is_current  boolean not null default false,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  unique (league_id, name)
);
create unique index one_current_season_per_league on seasons (league_id) where is_current;

create table matches (
  id                 bigserial primary key,
  league_id          bigint not null references leagues(id),
  season_id          bigint not null references seasons(id),
  match_no           int    not null,
  role               text,
  person1_id         bigint not null references people(id),
  character1_id      bigint references characters(id),
  person2_id         bigint not null references people(id),
  character2_id      bigint references characters(id),
  winner_id          bigint not null references people(id),
  score1             int not null default 0 check (score1 >= 0),
  score2             int not null default 0 check (score2 >= 0),
  external_ref       text,
  source             text not null default 'manual' check (source in ('manual','import','seed','fill_from_game')),
  note               text,
  idempotency_key    uuid unique,
  created_by_user_id bigint references users(id),
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  check (person1_id <> person2_id),
  check (winner_id in (person1_id, person2_id)),
  unique (season_id, match_no)
);
create index matches_season_live on matches (season_id) where deleted_at is null;
create unique index matches_external_ref_per_league
  on matches (league_id, external_ref) where external_ref is not null and deleted_at is null;

create table connector_cache (
  key         text primary key,
  body        jsonb not null,
  fetched_at  timestamptz not null default now(),
  ttl_seconds int
);

create table connector_debug (
  id          bigserial primary key,
  connector   text not null,
  call        text not null,
  body        jsonb not null,
  created_at  timestamptz not null default now()
);

create table events_log (
  id            bigserial primary key,
  league_id     bigint references leagues(id),
  actor_user_id bigint references users(id),
  kind          text not null,
  payload       jsonb not null,
  created_at    timestamptz not null default now()
);
create index events_log_league on events_log (league_id, id);
