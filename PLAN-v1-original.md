# Arena: build plan

**Arena** is a place for friends to track their games against each other, across **multiple games**. Each person can **connect their accounts from different games** (their MLBB account, later others), and Arena keeps leagues, seasons, head-to-heads and stats for every game in one app.

**The first game is Mobile Legends: Bang Bang (MLBB).** The first league is **Seven Sins**, our MLBB 1v1 league, and that's what this plan builds first. Everything is designed from day one so adding a second game is a new *connector + game definition*, not a rewrite (section 1.1).

It's a mobile app for that league. Players spin a wheel to draw who plays whom and in which role. They face off on a versus screen, lock in heroes, record kills and the winner, and the app keeps season stats.

This file is the complete brief. It records everything decided while building the first web version (a single HTML page backed by a Google Sheet). It also says how to rebuild it properly as a **React Native (Expo) app** with **its own API and database** on our server. Hand it to Claude Code as-is and work through the milestones in section 13.

---

## 1. Decisions at a glance

| Topic | Decision |
|---|---|
| Client | React Native with Expo (managed workflow), TypeScript, Expo Router |
| Server | Our own server: Node.js + TypeScript API (Fastify) and a PostgreSQL database |
| Google Sheet | Retired. The new DB is the single source of truth. Current season data is imported once (Appendix A). An optional CSV export replaces the sheet's "look at the data" role |
| Name | **Arena**. A multi-game app: games → leagues → seasons → matches. MLBB is game #1; "Seven Sins" is league #1 |
| Game accounts | Each person can link one account per game (MLBB first) through that game's **connector**. These are *game* accounts, not Arena logins |
| Arena accounts | None. No sign-up or passwords for Arena itself. Each league has a shared **league PIN** for writes; reads are open to anyone with the app |
| Sync | Every phone reads from the API. Live updates over Server-Sent Events (SSE), with polling as fallback |
| Hero art | Initials on the role colour by default, plus user uploads. Official portraits come through our own MLBB connector (section 10.3) and are cached on our server, behind a setting |
| MLBB connector | **Decided: we build our own** (section 10.3). Our server talks to Moonton's public web services directly. No third-party API (Rone Arena or similar) ever sees a player's Role ID, verification code or session token |
| Theme | Dark only. Night indigo with one gold accent (section 8) |
| Platforms | iOS and Android. Expo web is a nice-to-have, not a goal |

---

## 1.1 Multi-game design (applies to everything below)

**Words we use**
| Generic term (code, DB, API) | MLBB name in the UI | Meaning |
|---|---|---|
| game | Mobile Legends | A supported game, defined by a game definition + optional connector |
| person | player | A friend. Global across games and leagues |
| game account | MLBB account | A person's linked account in one game (Role ID + Zone ID for MLBB) |
| league | Seven Sins | A friend group playing one game, with its own PIN, players, roles and seasons |
| character | hero | What you pick in a match. Per game |
| role | role | A category for the draw wheel (Fighter, Tank…). Per league |
| match | match | One 1v1 result. Belongs to a league season |

**Game definition** (`packages/shared/games/<gameId>.ts`), one file per game:
```ts
export const mlbb: GameDefinition = {
  id: "mlbb",
  name: "Mobile Legends: Bang Bang",
  shortName: "MLBB",
  characterNoun: { one: "hero", many: "heroes" },
  defaultRoles: [
    { name: "Fighter", color: "#E4574A", icon: "sword" }, { name: "Tank", color: "#B97A40", icon: "shield" },
    { name: "Assassin", color: "#9B5DE5", icon: "dagger" }, { name: "Mage", color: "#4D8DF6", icon: "wand" },
    { name: "Marksman", color: "#E9B23B", icon: "target" }, { name: "Support", color: "#3FBF8C", icon: "heart" }
  ],
  score: { label: "kills", min: 0, max: 5 },          // stepper range in the face-off
  matchRef: { label: "BattleID", pattern: /^\d{15,20}$/ },
  accountFields: [{ key: "roleId", label: "Role ID" }, { key: "zoneId", label: "Zone ID" }],
  seedCharacters: "seed/mlbb/heroes.csv",
  connector: "mlbb"                                   // null for games without one
};
```
The app reads everything game-specific from this (labels, stepper range, role defaults, account fields, what "Fill from game" asks for). No `if (game === "mlbb")` in screens.

**Connector interface** (`apps/api/src/connectors/types.ts`). Every game's connector implements this; MLBB is the first (section 10.3):
```ts
interface GameConnector {
  id: string;                                                   // "mlbb"
  startLink(fields: Record<string,string>): Promise<{ step: "code_sent" }>;
  finishLink(fields: Record<string,string>, code: string): Promise<{ session: EncryptedSession; profile: AccountProfile }>;
  unlink(session: EncryptedSession): Promise<void>;
  profile(session: EncryptedSession): Promise<AccountProfile>;   // name, rank, avatarUrl, externalId
  recentMatches(session: EncryptedSession, cursor?: string): Promise<{ items: ExternalMatchSummary[]; next?: string }>;
  matchDetail(session: EncryptedSession, ref: string): Promise<ExternalMatch>; // sides: externalAccountId, characterExternalId, score, won
  syncCharacters?(): Promise<ExternalCharacter[]>;              // name, role, externalId, imageUrl
}
```
The server maps `ExternalMatch` sides to Arena persons through their linked game accounts (`game_accounts.external_id`).

**App shape**
- A **league switcher** in the header: tap the league name and pick another league (shows each league's game icon). The last used one is remembered. With only one league, the switcher is just a label.
- Every tab (Play, Stats, History, Settings) works on the current league.
- **Settings › My game accounts**: one row per supported game. "Link" runs that game's connector flow; linked rows show the in-game name, rank and avatar, plus "Unlink".
- **Settings › Leagues**: create a league (choose a game, name, PIN), and add people to it from the global people list.
- Stats are per league and season. A person's page can later show all their leagues across games side by side.

**Adding game #2 later** = add a game definition, seed its characters, optionally write a connector, then create a league for it. Nothing else changes.

---

## 2. Background: what exists today

Built in one session, this is the history so the new app keeps what worked:

1. **Google Sheet "MLBB History 1v1".** It had two original tabs:
   - **MOH**: a different group (John, Rauf, Arsalan), season 42. Not part of this app; leave it out.
   - **Seven Sins**: our group (Abdaal, Rauf, Arsalan). Matches 1–43, plus a stats block.
2. We added the **Season Log**, **Dashboard**, **Lists** and **Media** tabs. The Season Log has a clean match log with dropdowns. The Dashboard has formula-driven standings, head to head, win % by role, top heroes and charts. Lists holds players, roles, 133 heroes with roles and the current season name. Media holds uploaded pictures.
3. **Three new matches** (44–46, Abdaal vs Rauf) were added from result screenshots. Heroes were read from portraits and item builds; Julian and Vale are best guesses (see Appendix A).
4. **Web app "Arena"** (single index.html). It went through these iterations based on feedback, and every item below is a requirement for the new app:
   - The wheel and the Spin button must fit on **one phone screen with no scrolling**.
   - **No colour per player** in the UI. Coloured names looked like someone had won or lost. Players are neutral; only the **winner gets gold**.
   - **Bottom tab bar** on mobile: Play, Stats, History, Settings.
   - Main actions up front; rarely used things (season close, connection, pictures) live in Settings.
   - Hero picking must be fast: a bottom sheet of big tiles opened on the round's role, tap to lock in, then it opens for the other player automatically.
   - **Do not show a player's most-picked heroes in the picker.** The opponent would see them and plan around them. No pick history in the picker at all.
   - No hero bans.
   - Stats must be **visual, not tables**: podium, rings, race chart, rivalry bars, role heat grid, hero bars, with animation.
   - Role icons: Fighter = sword, Tank = shield, Assassin = dagger, Mage = wand, Marksman = crosshair, Support = heart with a plus.
   - Settings manages **players and roles** so a new season or a new player needs no code changes.
   - **Close season** archives the season and starts a fresh one.
   - It must open fast: show cached data instantly, refresh in the background.

---

## 3. Domain rules

### 3.1 Players
- A name, an optional photo and an `active` flag. Removing a player sets `active = false`; their past matches stay and still count in old seasons.
- "Playing tonight" on the Play screen is a temporary subset of active players. Every player is selected by default; it's kept on the device only.
- Players have **no colour in the UI**. In charts only, each player gets a series colour by their order in the player list (section 8.3). It marks who's who and never means winning or losing.

### 3.2 Roles
- Default roles, in this order: Fighter, Tank, Assassin, Mage, Marksman, Support. Each has a colour and an icon (section 8.2).
- Roles are editable in Settings (add, remove, reorder). Every active role is a slice on the wheel.
- A custom role gets a fallback colour from an extra palette, chosen by a stable hash of its name, and a generic icon.
- The **match role is the round's role** drawn by the wheel. It can differ from a hero's own primary role (e.g. Julian is listed as Fighter but has been played in Mage and Assassin rounds). Store both: `match.role` and `hero.primary_role`.

### 3.3 Heroes
- 133 heroes with a primary role (Appendix B). Seeded on first run. Editable later (add new heroes when MLBB releases them).
- A hero may be picked by both players in the same match (mirror matches happen: Brody vs Brody, Hanabi vs Hanabi). No bans, no uniqueness rule.

### 3.4 Matches
Fields: season, match number within the season, role, player 1 + hero 1, player 2 + hero 2, kills for each side (0–5 in the UI, but any non-negative integer is valid), winner, created time.

Rules learned from the real data:
- **The winner is recorded separately and is not derived from kills.** There are draws on kills with a declared winner (1-1, 2-2, 0-0). Never compute the winner from the score.
- The winner must be player 1 or player 2. Player 1 ≠ player 2.
- Heroes can be blank for old imports (treated as unknown). New matches require both heroes.
- Role can be blank for old imports. New matches always have a role.
- The match number is per season, counting up from 1 in save order. It's shown as "Match 47".
- Which player is "player 1" (left side) is random at draw time.

### 3.5 Seasons
- Exactly one **current** season at a time, with a name (e.g. "Season 1").
- **Close season**: requires typing `CLOSE` and a new season name different from the current one. It sets the current season's `ended_at`, creates the new season as current, and keeps players, roles, heroes and pictures. Old seasons stay viewable in Stats and History through a season picker. Nothing is deleted.
- Season names: letters, digits, spaces, `.'&-` only.

### 3.6 The draw (wheel)
- Inputs: the active roles and the pairs among tonight's players (every unordered pair; 3 players means 3 pairs).
- Each spin draws one role uniformly at random and one pair uniformly at random, independently. Then it randomises which player is on the left.
- The animation must land on the drawn result (compute the result first, then animate to it). See section 7.1.
- Optional later feature: "fair draw", which weights pairs that have played each other least this season.

### 3.7 Stats definitions (all per season unless noted)
- **Played** = matches the player appears in. **Wins** = matches where they're the winner. **Losses** = played − wins.
- **Win %** = wins / played, shown to one decimal. Show "–" when played = 0.
- **Kills** = the player's kills summed across their matches. **Deaths** = the opponent's kills in those matches. **K/D** = kills / deaths (if deaths = 0, show kills).
- **Standings order**: wins descending, then win % descending.
- **Leader** = the top of the standings, if they've played at least one match.
- **Form** = results in time order; show the last 10 (oldest left) on cards and the last 5 where space is tight.
- **Hot streak** = the longest run of consecutive wins, counted back from each player's latest match; show the best player and count.
- **Head to head (A vs B)** = wins of A over B and of B over A in matches between them only.
- **Win % by role** = per player per role: wins / matches in that role. Show the match count. "No games" when zero.
- **Best role** = the highest win % among roles with at least 2 matches.
- **Signature hero** = the player's most-picked hero.
- **Most picked heroes** = picks counted across both sides; wins = picks where that side won. Top 8 by picks, ties alphabetical.
- **Season race** = for each player, cumulative wins after match 0..N.
- **Most played role** = the role with the most matches.

Reference values to test against, from the current season after import (46 matches):

| Player | Played | W | L | Win % | Kills | Deaths | K/D |
|---|---|---|---|---|---|---|---|
| Rauf | 29 | 21 | 8 | 72.4% | 54 | 26 | 2.08 |
| Arsalan | 32 | 14 | 18 | 43.8% | 38 | 53 | 0.72 |
| Abdaal | 31 | 11 | 20 | 35.5% | 39 | 52 | 0.75 |

Head to head: Rauf 11–3 Abdaal; Arsalan 9–8 Abdaal; Rauf 10–5 Arsalan. Most picked hero: Brody (7 picks). Most played role: Marksman (16).

---
## 4. Architecture

```
┌──────────────────────┐        HTTPS + JSON         ┌──────────────────────────┐
│  Expo app (iOS/And.) │ ─────────────────────────▶ │  API (Fastify, Node 20)   │
│  React Query cache   │ ◀── SSE /events (live) ─── │  zod validation           │
│  MMKV offline cache  │                             │  Drizzle ORM              │
└──────────────────────┘                             │  /uploads (images)        │
                                                     └────────────┬─────────────┘
                                                                  │
                                                         ┌────────▼────────┐
                                                         │  PostgreSQL 16   │
                                                         └─────────────────┘
```

### 4.1 Repository layout (monorepo, pnpm workspaces)
```
arena/
  apps/
    mobile/            Expo app (Expo Router, TypeScript)
    api/               Fastify server (connectors/mlbb lives here)
  packages/
    shared/            types, zod schemas, stats functions, game definitions (games/mlbb.ts)
  infra/
    docker-compose.yml postgres + api + caddy (TLS)
    Caddyfile
  seed/mlbb/
    matches.csv        Appendix A
    heroes.csv         Appendix B
  PLAN.md              this file
```
Put the **stats maths in `packages/shared`** as pure functions with unit tests (section 3.7 reference values). The server returns raw data; the app computes stats. The server can reuse the same functions for any summary endpoint.

### 4.2 Client stack
- Expo SDK (latest stable), Expo Router (file-based tabs), TypeScript strict.
- `@tanstack/react-query` for server data with `react-native-mmkv` persistence. The app opens with the last synced data instantly, then refetches.
- `react-native-reanimated` + `react-native-gesture-handler` for the wheel, podium, rings and bars.
- `react-native-svg` for charts and icons, or `@shopify/react-native-skia` if wheel performance needs it (start with SVG + Reanimated).
- `@gorhom/bottom-sheet` for the hero picker.
- `expo-image` for pictures (caching), `expo-image-picker` + `expo-image-manipulator` for uploads (resize to 512px, JPEG 0.8).
- `expo-haptics`: a light tick as the wheel slows, a success haptic on save.
- Fonts with `expo-font`: Inter (400/500/600/700) and Barlow Condensed (600/700).
- `react-native-event-source` (or `fetch` streaming) for SSE.

### 4.3 Server stack
- Node 20, Fastify, `@fastify/cors`, `@fastify/multipart`, `@fastify/static` (serves `/uploads`), `@fastify/rate-limit`.
- Drizzle ORM + drizzle-kit migrations, PostgreSQL 16.
- zod schemas from `packages/shared` for request validation.
- Docker Compose: `db` (postgres with a volume), `api`, `caddy` (automatic HTTPS for `api.<our-domain>`).
- Environment: `DATABASE_URL`, `LEAGUE_PIN` (write PIN), `PUBLIC_URL`, `UPLOAD_DIR`.

### 4.4 Auth (no accounts)
- Reads (`GET`) are open.
- Writes require the header `X-League-Pin: <pin>`. Compare it with `LEAGUE_PIN` in constant time. Wrong PIN = 401.
- The app asks for the PIN once (Settings › League) and stores it in `expo-secure-store`.
- Rate-limit writes (e.g. 60/min per IP).

---

## 5. Database schema (PostgreSQL, multi-game)

```sql
create table games (
  id          text primary key,              -- 'mlbb'
  name        text not null,
  active      boolean not null default true
);

create table people (                         -- friends, global across games and leagues
  id          serial primary key,
  name        text not null unique,
  photo_path  text,
  created_at  timestamptz not null default now()
);

create table game_accounts (                  -- a person's linked account in one game
  id           serial primary key,
  person_id    int  not null references people(id),
  game_id      text not null references games(id),
  external_id  text not null,                 -- MLBB: "roleId:zoneId"
  display_name text, rank text, avatar_url text,
  session_enc  bytea,                         -- AES-256-GCM, key from env, never sent to the app
  session_expires_at timestamptz,
  status       text not null default 'linked',  -- linked | needs_relink | unlinked
  linked_at    timestamptz not null default now(),
  last_used_at timestamptz,
  unique (person_id, game_id),
  unique (game_id, external_id)
);

create table leagues (
  id          serial primary key,
  game_id     text not null references games(id),
  name        text not null,                  -- 'Seven Sins'
  pin_hash    text not null,                  -- argon2 hash of the league PIN
  created_at  timestamptz not null default now(),
  unique (game_id, name)
);

create table league_members (                 -- who plays in a league, and in what order
  league_id   int not null references leagues(id),
  person_id   int not null references people(id),
  sort_order  int not null default 0,         -- list order; also chart series order
  active      boolean not null default true,
  primary key (league_id, person_id)
);

create table roles (                          -- per league, used by the wheel
  id          serial primary key,
  league_id   int  not null references leagues(id),
  name        text not null,
  sort_order  int  not null default 0,
  active      boolean not null default true,
  color       text,                           -- null = game default or fallback palette
  icon        text,                           -- 'sword' | 'shield' | 'dagger' | 'wand' | 'target' | 'heart' | null
  unique (league_id, name)
);

create table characters (                     -- heroes for MLBB; per game
  id            serial primary key,
  game_id       text not null references games(id),
  name          text not null,
  primary_role  text not null,                -- the character's own role (free text)
  external_id   text,                         -- id in the game's data (MLBB hero id)
  image_path    text,                         -- our upload, wins over remote
  remote_image_url text,                      -- from the connector sync, optional
  active        boolean not null default true,
  unique (game_id, name),
  unique (game_id, external_id)
);

create table seasons (
  id          serial primary key,
  league_id   int not null references leagues(id),
  name        text not null,
  is_current  boolean not null default false,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  unique (league_id, name)
);
create unique index one_current_season_per_league on seasons (league_id) where is_current;

create table matches (
  id            serial primary key,
  season_id     int not null references seasons(id),
  match_no      int not null,                    -- 1..n within season
  role          text,                            -- round role (nullable for imports)
  person1_id    int not null references people(id),
  character1_id int references characters(id),
  person2_id    int not null references people(id),
  character2_id int references characters(id),
  winner_id     int not null references people(id),
  score1        int not null default 0 check (score1 >= 0),   -- MLBB: kills
  score2        int not null default 0 check (score2 >= 0),
  external_ref  text,                            -- MLBB: BattleID
  source        text not null default 'manual',  -- manual | import | fill_from_game
  note          text,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz,                     -- soft delete for "undo"
  check (person1_id <> person2_id),
  check (winner_id in (person1_id, person2_id)),
  unique (season_id, match_no)
);
create index on matches (season_id) where deleted_at is null;
create unique index on matches (external_ref, season_id) where external_ref is not null and deleted_at is null;

create table connector_cache (
  key         text primary key,                  -- 'mlbb:match:495691682190375505'
  body        jsonb not null,
  fetched_at  timestamptz not null default now(),
  ttl_seconds int                                 -- null = keep forever
);

create table events_log (                         -- audit trail, also feeds SSE
  id          bigserial primary key,
  league_id   int references leagues(id),
  kind        text not null,                      -- match.created, match.updated, lists.updated, season.closed, media.updated, account.linked
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
```

- `match_no` is assigned in a transaction: `select coalesce(max(match_no),0)+1 from matches where season_id=$1 for update`.
- Editing or deleting a match doesn't renumber the others.
- Every write inserts an `events_log` row and broadcasts it over SSE to that league's listeners.
- Names in this plan: "player" in the UI = `people` + `league_members`; "hero" in the MLBB UI = `characters`; "kills" = `score1/score2`.

---

## 6. API

Base URL `https://api.<domain>/v1`. JSON everywhere. League-scoped routes live under `/leagues/:leagueId/...`; the paths below are written without that prefix for brevity, except where marked global. Errors look like `{ "error": { "code": "BAD_PIN", "message": "..." } }`.

### 6.1 Read
| Method & path | Returns |
|---|---|
| `GET /games` (global) | Supported games and their definitions' public parts |
| `GET /leagues` (global) | All leagues with their game |
| `GET /people` (global) | All people with photo and linked game accounts (profile fields only) |
| `GET /bootstrap` | Everything for one league in one call: `{ league:{id,name,gameId}, game, season:{id,name}, seasons:[...], members:[...], roles:[...], characters:[...], matches:[...] (current season), version }` |
| `GET /seasons` | All seasons, newest first |
| `GET /seasons/:id/matches` | Matches of a season (for the season picker in Stats/History) |
| `GET /events` | SSE stream for the league. Each event is `{ id, kind, payload, version }`. Clients refetch `/bootstrap` (or patch the cache) on any event |
| `GET /export/season/:id.csv` | CSV of a season (replaces "look at it in Sheets") |
| `GET /uploads/...` | Static images |

`version` is a number that increases on every write (e.g. the max `events_log.id`). The client sends `If-None-Match`/`?since=` to skip work when nothing changed.

### 6.2 Write (header `X-League-Pin` required)
| Method & path | Body | Notes |
|---|---|---|
| `POST /matches` | `{ role, person1Id, character1Id, person2Id, character2Id, winnerId, score1, score2, externalRef? }` | Current season only. Returns the match with `matchNo`. Has an idempotency key header `Idempotency-Key` so a retried save never double-inserts |
| `PATCH /matches/:id` | any match field | For fixing mistakes from History |
| `DELETE /matches/:id` | none | Soft delete. Powers "Undo" for 10 s after saving |
| `PUT /members` | `[{ personId?, name, sortOrder, active }]` | Replaces the league's player list (new names create people; missing ones → `active=false`, never hard-deleted) |
| `PUT /roles` | `[{ id?, name, sortOrder, active, color?, icon? }]` | Same pattern |
| `POST /characters` / `PATCH /characters/:id` (global, per game) | `{ gameId, name, primaryRole }` | For new MLBB heroes |
| `POST /leagues` (global) | `{ gameId, name, pin }` | Creates a league with the game's default roles and a "Season 1" |
| `POST /seasons/close` | `{ confirm:"CLOSE", newName }` | Transaction: end current, create new current. 409 if the name exists |
| `POST /media/person/:id` (global) | multipart `file` | Server resizes to 512px (sharp), saves, sets `photo_path` |
| `POST /media/character/:id` (global) | multipart `file` | Same for heroes |
| `DELETE /media/person/:id` / `DELETE /media/character/:id` | none | Removes the picture |
| `POST /pin/check` | none | 204 if the PIN is right (used by the Settings screen) |

### 6.3 Seeding and import
- `pnpm --filter api seed` creates game `mlbb`, imports `seed/mlbb/heroes.csv` as characters, creates people Abdaal, Rauf and Arsalan, creates league "Seven Sins" (game mlbb, PIN from env `SEED_LEAGUE_PIN`) with those three as members in that order and the default MLBB roles, and creates "Season 1" as current. It then imports `seed/mlbb/matches.csv` with `match_no` from the file.
- Import maps names to ids. A hero name not found fails loudly.

---

## 7. Screens and behaviour

Navigation: **bottom tabs**: Play, Stats, History, Settings. Icons: wheel, trophy, clock (history), sliders. The active tab is gold, with a small gold bar on top and a faint gold background. The top header is slim: logo mark "A", the app name "Arena" with the league name "Seven Sins" under it, and a sync dot (green synced, grey syncing, red offline). The season appears as a gold badge on the Play screen.

### 7.1 Play: draw (must fit one phone screen, no scroll)
Top to bottom:
1. **Season strip** (one line): gold badge with the season name, "46 matches", "Leader ♛ Rauf 21–8".
2. **Tonight's players**: chips with a gold dot when selected, grey when not. Tapping toggles one. Disabled while spinning.
3. **Wheel**: size is `min(screenWidth − 32, screenHeight − header − tabbar − buttons − ~120)`, clamped 220–460.
   - Outer ring: one slice per active role, in role colours, with the role name in white along the slice. Gold outer rim, gold pointer at the top centre.
   - Inner disc: one slice per pair. Text is "Name" in white bold and "vs Name" smaller in muted grey. Alternating dark indigo fills with thin gold dividers.
   - Centre hub: a circular button with a gold ring. It says "Spin" when idle, "…" while spinning and the drawn role (in its colour) when done. Tapping it spins, or after a draw goes to the face-off.
   - Animation: pick the result first. The outer ring turns clockwise about 5 full turns plus the offset; the inner ring turns counter-clockwise about 6 turns. Duration 4 s, ease-out quart (`1-(1-t)^4`). Add a small random offset inside the target slice so it doesn't always land dead centre. Light haptic ticks as slices pass the pointer, slowing with the wheel. Honour Reduce Motion (jump straight to the result).
4. **Result line** (after the spin): role pill, then "Rauf vs Arsalan" big.
5. **Buttons**: before a spin, one full-width gold "Spin the wheel". After a spin, a small "Re-spin" plus a big gold "Face-off".
6. **Latest results** (below the fold is fine): the last 5 matches with role pill, "A vs B", score and the winner in gold.

### 7.2 Play: face-off
- Title "Face-off", subtitle "Match 47 · Fighter round. Lock in both heroes, set kills, mark the winner." Small step chips: 1 Draw · 2 Face-off · 3 Save.
- Three columns: **left plate | VS | right plate**.
  - Plate: avatar circle (photo or first letter), name in Barlow Condensed, the season record under it ("21W 8L · 72.4%").
  - **Hero slot**: 4:5 card. Empty shows a dashed border and "＋ Choose hero". Set shows the hero picture, or a big role icon on a role-tinted gradient, with the hero name over a dark gradient at the bottom (ellipsis if long).
  - Kills stepper: − value +, clamped 0–5.
  - "Mark winner" button. When chosen, the plate gets a gold outline and gold top bar, the button turns solid gold with "♛ Winner", and the other plate fades to 55%.
  - Centre column: a huge gold "VS", the round's role pill, and "Head to head 11 – 3".
- **Sticky save bar** above the tab bar: status message on the left, "Back" and gold "Save match". Save is enabled only when both heroes and a winner are set.
- After saving: success haptic, toast "Match 47 saved. Rauf wins.", an **Undo** link for 10 s (soft delete), then it returns to the draw screen.

### 7.3 Hero picker (bottom sheet)
- Header: "Lock in a hero for" + the player name, a "Random" button and a close button.
- Role tabs (horizontal scroll), each with its icon. The round's role is preselected and labelled "· this round". An "All" tab is last.
- A grid of tiles, about 3 per row on phones, 6–7 on tablets. Each tile is a 64px rounded square on the role gradient showing the hero picture or **initials** (first two letters, or the initials of a two-word name: "Yi Sun-shin" → "YS"), with a small role icon in the corner, and the name below.
- The currently chosen hero has a gold border.
- Search field at the bottom: typing searches all heroes, ignoring the role tab.
- Tapping a tile locks it in and closes the sheet. If the other side has no hero yet, the sheet reopens for them after 250 ms.
- "Random" picks a random hero from the current tab.
- **No pick history, win rates or "go-to" heroes in the picker** (anti-counterpick rule).

### 7.4 Stats (visual first, minimal reading)
Has a season picker at the top (defaults to the current season). Sections, in order:
1. **Podium**: 2nd, 1st, 3rd. Avatars, names, "21W 8L · 72.4%". Block heights scale with wins (40 + 110 × wins/maxWins px), animating up over 1 s. The leader gets a gold block, a glowing avatar ring and a ♛.
2. **Headline numbers** (2×2 on phones): Matches and Total kills (counting up over 0.9 s), Hot streak ("Arsalan · 3W"), Most played role.
3. **Player cards**: a **win-rate ring** (86px, 8px stroke in the player's series colour, animating to the value), the name with a series-colour dot, record, K/D, best role, signature hero, and a form strip of the last 10 (gold = win, dark blue = loss, empty = no match).
4. **Season race**: a line chart of cumulative wins per match, one line per player in their series colour, 2.5px. Labels at the line ends ("Rauf 21") nudged apart to avoid overlap, light gridlines, a y-axis, and x ticks every 10 on wide screens. Lines draw in over 1.4 s. Press-and-drag shows a crosshair and tooltip: "After match N", that match's result and each player's total.
5. **Head to head**: one row per pair, with names and win counts at each end and a split bar (each side's share in its series colour, 2px gap) that animates in.
6. **Win rate by role**: a grid with roles as rows (role pill) and players as columns. Cells are gold with opacity 0.08 + 0.8 × winRate, dark text when above 55%. The cell shows "57%" with a small "(7)"; "no games" cells are dashed. Tap for a tooltip.
7. **Most picked heroes**: top 8, as a horizontal bar per hero (gold for wins, dark blue for losses, scaled to the max picks), with "7 picks" on the right.

All values in text stay white or muted; series colours appear only on marks (lines, rings, dots, bars). Tap any mark for a tooltip with exact numbers. Honour Reduce Motion.

### 7.5 History
- Season picker and a search box (player, hero or role).
- A list of cards, newest first. Each shows "#46", the role pill, "Abdaal (Xavier) 2–0 Rauf (Vale)" with the winner bold and gold with a ♛, and the time.
- Swipe or long-press for **Edit** (same form as the face-off, prefilled) and **Delete** (confirm).

### 7.6 Settings
Cards, in this order:
1. **Players and roles**: chips with ×, an "Add" input for each, drag to reorder, and one "Save" button (PUT both lists). Help text: "Removing someone keeps their old matches."
2. **Season**: "Current season: Season 1". New name field (placeholder: the next number, e.g. "Season 2"), "Type CLOSE to confirm", and a red outlined "Close season and start new one". Show progress and the result.
3. **League connection**: server URL (prefilled at build time), PIN field, "Check" (calls `/pin/check`) and the sync status.
4. **Player photos**: a chip per player with their avatar; tap to pick an image and upload it.
5. **Hero pictures**: a searchable grid of hero tiles; tap to upload or replace (long-press to remove).
6. **Data**: "Export season as CSV" (share sheet), app version.

---

## 8. Design system

### 8.1 Colour and type tokens
```
bg        #080B18   (with a soft violet glow top-right: rgba(91,72,255,.25), and a faint gold glow top-left)
surface1  #11162E   cards
surface2  #182042   inputs, tiles, empty bars
line      #2A3366   borders, dividers
ink       #EEF1FF   primary text
mute      #96A0CC   secondary text
gold      #F0BD4F   the one accent: winner, leader, primary buttons (gradient #FFD77A → #E8A925, text #1D1405)
goldBg    #2B2310
ok        #5FE0A0   sync dot only
bad       #FF6F86   errors, the danger button
loss      #3A4270   loss bars and form dots
```
- Fonts: **Inter** for UI (15px body, 13px labels) and **Barlow Condensed 700** for names, numbers, "VS" and titles (30px screen titles, 34–84px for VS).
- Radius 10 (controls), 12–16 (cards), 999 (chips). Minimum touch target 44px.
- Cards have a 1px `line` border and a subtle top highlight gradient.

### 8.2 Roles
| Role | Colour | Icon |
|---|---|---|
| Fighter | #E4574A | sword |
| Tank | #B97A40 | shield |
| Assassin | #9B5DE5 | dagger |
| Mage | #4D8DF6 | wand with sparkles |
| Marksman | #E9B23B | crosshair / target |
| Support | #3FBF8C | heart with a plus |
| Extra roles | #4DA3FF, #FF8A3D, #2CC7C0, #C06BFF, #A8C23A, #E66FA0 (by name hash) | generic wheel icon |

Role pill = 14px icon + name in the role colour on a 16% tint of it.

### 8.3 Chart series (player identity in charts only)
`#338CED` (blue), `#E76624` (orange), `#00A888` (aqua), then `#9887EF`, `#D28E05`, `#E24D8B`. Assigned by player `sort_order`, never by rank, so a player keeps their colour all season. The first three were checked for colour-blind separation and contrast on surface1.

### 8.4 Motion
Wheel 4 s ease-out; podium, bars and rings 1–1.2 s `cubic-bezier(.2,.8,.2,1)`; race lines 1.4 s draw-in; count-ups 0.9 s. All off under Reduce Motion.

---

## 9. Sync, caching and offline
- On launch: render from the MMKV-persisted React Query cache immediately, then call `GET /bootstrap`.
- Subscribe to `GET /events` (SSE). On an event, invalidate `bootstrap` (or patch matches). Fall back to polling every 45 s if SSE drops; reconnect with backoff.
- Refetch on app foreground.
- Don't refresh the face-off screen under the user while they're entering a match (apply incoming data after save or back).
- Offline save: queue the match with its idempotency key and retry when online. Show "Saved on this phone, will sync" and a pending badge in History.
- The sync dot in the header reflects the state.

---

## 10. Hero images
- The official hero portraits are Moonton's copyrighted artwork. Don't scrape or bundle them in the app or store them on our server without permission; that matters especially if the app ever goes on an app store.
- Default experience (already designed): initials on the role gradient with a role icon. It looks deliberate, not missing.
- Our own option: any user uploads a picture per hero in Settings › Hero pictures (stored on our server, shared to every phone). The same goes for player photos.
- If we want official art later, check Moonton's fan-content / brand guidelines first and only use sources that allow it; keep the upload path as the fallback.

### 10.1 Reference only: Rone Arena API (hero data and portrait links)

> We studied this project to learn how it works. **We will not call it in production.** We rebuild the parts we need ourselves (section 10.3).

An unofficial community MLBB API, `https://github.com/ridwaanhall/rone-arena-api`, hosted at `https://arena.rone.dev`. Docs are at `/api/docs` and the schema at `/api/openapi.json`.
- Useful endpoints: `/api/heroes` (hero list), `/api/heroes/positions` (filter by role and lane, includes role), `/api/heroes/{hero}` (full profile with role, head and portrait image URLs) and `/api/academy/heroes/catalog` (portrait, large portrait, splash art).
- Licence: BSD-3-Clause. Keep attribution to Moonton and to ridwaanhall/RoneAI. The project says it isn't affiliated with Moonton and that game assets belong to their owners. The images it links to are still Moonton's artwork.
- Some hero endpoints may need the project's own access keys and answer `503 NOT_CONFIGURED` without them. Test the live endpoints before relying on them, and pin to the fields we need.
- How to use it, if we go this way:
  1. A server-side job (`pnpm --filter api sync:heroes`, daily) calls the API. It upserts heroes (name, primary role) and stores the **portrait URL** in a `characters.remote_image_url`. Map by normalised name (lowercase, strip punctuation), and log any hero names that don't match our list.
  2. The app shows `image_path` (our own upload) first, then `remote_image_url`, then initials on the role gradient.
  3. Load remote images through `expo-image` with caching and a fallback to initials on error, so a dead link never breaks a tile.
  4. A Settings switch, "Use online hero portraits", is **off by default**. Show attribution ("Hero data: Rone Arena API · Assets © Moonton") on the Settings screen when it's on.
  5. Treat it as private, friends-only use. Before any public App Store or Play Store release, remove remote portraits or get permission.
- Don't let the app depend on it. If the API is down, everything still works with uploads and initials.

### 10.2 Reference only: Rone Arena account endpoints

> Again, for reference. The features below are built through our own connector in section 10.3, not through arena.rone.dev.

The same API has account endpoints:
- Sign-in: `POST /api/user/auth/send-vc` sends a verification code to the player's in-game account, using their role ID and zone ID. `POST /api/user/auth/login` swaps the code (valid 5 minutes) for a JWT and session token. There is also `POST /api/user/auth/logout`.
- With the token: `GET /api/user/info` (profile: name, level, rank, country, IDs), `GET /api/user/season` (seasons played), `GET /api/user/matches` (recent matches for a season, paginated) and `GET /api/user/matches/{match_id}` (full per-player breakdown of one match). `GET /api/user/stats` gives wins, total matches, MVPs, win streak and top heroes.
- Caution: the stats, seasons, matches and match-detail endpoints are already marked **deprecated** in its schema, so they may stop working. The hero, academy and user endpoints need the project's access keys when self-hosted (without them they return `503 NOT_CONFIGURED`).

What it could give us:
1. **Auto-fill a match from its BattleID.** The result screen shows a BattleID. After the face-off, pull that match's detail and fill both heroes and kills automatically, with no reading portraits. Store it in `matches.external_ref` (already in the schema) to block duplicates.
2. **Import button.** List the signed-in player's recent matches, filter to 1v1 custom games against league members, and let them tick which to import into the current season.
3. **Profile flair** on player cards: in-game name, rank and avatar.

How to do it safely:
- **Self-host it** (Python 3.12 + FastAPI; `uv sync`, `.env` with `SECRET_KEY`; `uv run fastapi run`) next to our API, rather than sending everyone's login codes and session tokens through the public arena.rone.dev server.
- Each player links their own account once from Settings ("Link MLBB account": role ID, zone ID, then the code from the game). Store their session token encrypted on our server only, never in the app. Let them unlink at any time.
- Feature-flag it, and make it optional per player. Manual entry stays the default path, because deprecated endpoints can disappear.
- Credit Moonton and ridwaanhall/RoneAI (BSD-3-Clause) on the Settings screen.
- Using game account data through an unofficial API may go against Moonton's terms of service. It's each player's own choice to link their account; keep it to the friends group.

---

### 10.3 Decided: our own MLBB connector

**Why.** Rone Arena is a thin go-between: every request it serves is forwarded to Moonton's own web services, the ones the official mobilelegends.com website uses. If players sign in through someone else's server, their **session token passes through that server**, and whoever runs it could make account requests as them while the token is valid. Their hosted service is also rate-limited. So we copy the *logic*, not the service: our server talks to Moonton directly, and tokens never leave our infrastructure.

**What we learned from their source code** (github.com/ridwaanhall/rone-arena-api, BSD-3-Clause, read on 2026-12-11):
- The upstream **hosts and route names are encrypted in their repo** with the author's private key (Fernet keys in `src/app/core/security.py`). We can't and won't decrypt them. We find the real addresses ourselves from the official website (step 1 below).
- **Request headers** they send to Moonton (`src/app/core/http.py`):
  - Hero/academy data: `Content-Type: application/json`, `Origin: https://www.mobilelegends.com`, `Referer: https://www.mobilelegends.com/`, a normal browser `User-Agent`, optional `x-lang` (e.g. `en`).
  - Account calls: `Content-Type: application/x-www-form-urlencoded; charset=UTF-8`, `Accept: */*`, the same Origin/Referer, plus the session token in **both** `authorization` and `x-token` headers (the raw JWT, without the "Bearer " prefix). Some battle-report calls also use `x-actid` / `x-appid` headers; their values come from the official site's own requests.
- **Login flow** (`src/app/api/routers/user.py`):
  1. `send code`: form POST with `roleId` and `zoneId`. Moonton mails a verification code to the player's **in-game mailbox**.
  2. `login`: form POST with `roleId`, `zoneId` and `vc` (the code, valid 5 minutes). The response holds a **JWT** and a session `token`.
  3. `logout`: called with the JWT.
  - No password is ever involved.
- **Account data available with the token:** profile (name, level, rank, country, avatar, Role ID, Zone ID), overall stats (wins, matches, MVPs, streak, top heroes), seasons played, recent matches (paginated by cursor), **one match's full per-player breakdown** (heroes, kills, deaths, assists, result), frequent heroes, matches by hero, and friends. Rone marks several of these as deprecated upstream, so expect some to change.
- **Hero/academy data:** every call is a JSON POST to `{host}{basePath}/{sourceId}` with a body shaped `{ "pageSize": n, "pageIndex": 1, "filters": [{ "field": "...", "operator": "eq" | "hasAnyOf", "value": ... }], "sorts": [{ "data": { "field": "...", "order": "asc" | "desc" }, "type": "sequence" }] }`, plus extra selector keys per source. The answers include hero id, name, role, lane, and head/portrait/splash image URLs.
- **Rate limiting:** Moonton's firewall (Tengine) answers bursts from one IP with an **HTML page with status 405** instead of JSON. Rone retries once, then reports "rate limited". We must treat `405 + text/html` as "slow down".

**Step 1: capture the real endpoints (a person does this once, with their own account).**
1. On a computer, open the official MLBB website pages that offer sign-in with the in-game code, battle reports and the hero list.
2. Open the browser's developer tools › Network tab. Tick "Preserve log" and filter by Fetch/XHR.
3. Sign in with your own Role ID + Zone ID and the code from your in-game mail. Then open your profile, recent matches, one battle report and the hero list.
4. For each request, write into `apps/api/src/connectors/mlbb/endpoints.md`: method, full URL, headers (**redact the token**), request body and a trimmed sample response.
5. Put the hosts and paths in the server's `.env` (`MLBB_AUTH_BASE`, `MLBB_DATA_BASE`, `MLBB_STATS_BASE`, `MLBB_ACADEMY_BASE`, plus the route names). Don't hard-code them in the repo.

**Step 2: build `apps/api/src/connectors/mlbb/` (Node/TypeScript, inside our Fastify API), implementing the `GameConnector` interface from section 1.1.**
- `client.ts`: one `undici` pool. Sets the headers above (fixed, honest User-Agent string for our server, e.g. `Arena/1.0`; **do not rotate fake user agents or spoof `X-Forwarded-For`** as Rone does). 15 s timeout. Detects `405 + text/html`, then backs off (wait 60 s, max 1 retry) and returns `UPSTREAM_RATE_LIMITED`.
- `queue.ts`: a single-concurrency queue with a minimum 1.5 s gap between upstream calls, so we never burst.
- `auth.ts`: `sendCode(roleId, zoneId)`, `login(roleId, zoneId, vc)` → `{ jwt, token, expiresAt }` (read the expiry from the JWT `exp` claim), `logout(jwt)`.
- `account.ts`: `profile`, `seasons`, `recentMatches(seasonId, cursor)`, `matchDetail(matchId)`, `frequentHeroes`. Map raw responses into our own zod-validated types; keep the raw JSON in a debug column for 7 days.
- `heroes.ts`: `syncCharacters()` pages through the hero source and upserts into `characters` (game `mlbb`) (name, primary role, `external_id`, `remote_image_url`). Map names by normalised form (lowercase, strip spaces/punctuation: "Popol and Kupa", "Yi Sun-shin", "X.Borg"). Log unmatched names; never delete ours.
- `cache.ts`: Postgres-backed cache. Hero list: 24 h. Profile: 1 h. Recent matches: 2 min. **Match detail: forever** (a finished match never changes), keyed by match/battle id.

**Step 3: database.** Nothing extra is needed: the multi-game schema in section 5 already has `game_accounts` (encrypted session, profile fields, status), `characters.external_id` / `remote_image_url`, `matches.external_ref` / `source` and `connector_cache`. MLBB stores `external_id` as `"roleId:zoneId"` and the BattleID in `external_ref`. Encrypt sessions with AES-256-GCM using env `CONNECTOR_TOKEN_KEY` (32 bytes).

**Step 4: our API endpoints.** Generic for every game; `:gameId` = `mlbb`. Account routes are global; match routes are league-scoped and need the league PIN.
| Method & path | Does |
|---|---|
| `POST /accounts/:gameId/link/start` `{ personId, fields:{ roleId, zoneId } }` | Calls the connector's `startLink`. For MLBB the player gets a code in their in-game mail |
| `POST /accounts/:gameId/link/finish` `{ personId, fields, code }` | Calls `finishLink`, encrypts and stores the session in `game_accounts`, saves profile fields. Returns the profile only, **never the token** |
| `DELETE /accounts/:gameId/:personId` | Calls `unlink` and clears the session |
| `GET /leagues/:id/connector/match/:ref` | `matchDetail` through a linked member's session (cache first). Returns `{ characters:[c1,c2], scores:[s1,s2], winnerSide, durationSec, playedAt }` mapped to the league's people |
| `GET /leagues/:id/connector/recent/:personId` | `recentMatches`, each marked `alreadyImported` if its ref exists in this league |
| `POST /leagues/:id/connector/import` `{ personId, refs:[...] }` | Creates matches in the current season from details (`source='import'`). Skips duplicates. Leaves `role` empty for the player to set |
| `POST /games/:gameId/characters/sync` | Runs `syncCharacters()` now (also daily at 04:00 server time) |

**Step 5: app features.**
1. **Settings › My game accounts › Mobile Legends** (per person): "Link my MLBB account" → Role ID + Zone ID fields (show a hint: Profile in game, the numbers under your name) → "Send code" → "Enter the code from your in-game mail" → linked card with in-game name, rank and avatar → "Unlink". Copy shown on screen: "Your login stays on our server only. Unlink any time."
2. **Face-off › Fill from game**: after a match, tap "Fill from game", type or paste the **BattleID** from the result screen, and the app fills both heroes and kills, and pre-selects the winner. The player still confirms the round role and taps Save. If either player is linked, use their session.
3. **History › Import from game**: lists the linked player's recent matches, filtered to games where both sides are league players. Tick and import. Already-imported ones are greyed out.
4. **Hero portraits**: Settings switch "Show official hero portraits" (off by default). When on, tiles use `remote_image_url` (cached by `expo-image`) with initials as fallback. Our own uploads always win.
5. **Player cards in Stats**: show in-game name and rank under the league name when linked.

**Step 6: security rules (must-haves).**
- Sessions are encrypted at rest (AES-256-GCM), decrypted only in memory for a call, and **never** sent to the app, written to logs or returned by any endpoint.
- Redact `authorization`, `x-token`, `vc` and `roleId` in all request logging.
- Rate-limit `send-code` to 3 per player per 10 minutes, and `verify` to 5 tries per code.
- When a token expires or Moonton answers 401, mark the link "Needs re-linking" in Settings; never retry silently in a loop.
- Each connector sits behind its own server feature flag (`CONNECTOR_MLBB=on|off`). When it's off, or Moonton changes something, the app hides these buttons and everything else keeps working with manual entry.

**Step 7: terms and credit.**
- This is unofficial use of Moonton's public web services. It can break without notice and may go against Moonton's terms. Keep it for our friends group, optional per player, and don't put official portraits in a public app-store build without permission.
- Credit on the Settings › About screen: "Game data and assets © Moonton. Connector approach informed by ridwaanhall/rone-arena-api (BSD-3-Clause)."

**Acceptance for the connector.**
- [ ] A player can link, see their in-game name and rank, and unlink. The token never appears in the app, the network responses or the logs.
- [ ] Entering BattleID 495691682190375505 for match 45 fills Abdaal and Rauf's heroes and kills correctly (this also settles the Julian question in Appendix A).
- [ ] Importing the same BattleID twice creates one match.
- [ ] With `CONNECTOR_MLBB=off`, the app shows no MLBB buttons and works normally.
- [ ] A burst of 20 requests never reaches Moonton faster than one per 1.5 s.

## 11. Quality bar and accessibility
- The Play screen must fit without scrolling on a 390×844 phone with the tab bar showing (test on a small Android too, 360×740).
- Every touch target is at least 44px. Text contrast is at least 4.5:1 for body text.
- Identity is never by colour alone: chart legends plus labels at the line ends; the winner has both gold and a ♛.
- Screen reader labels on the wheel hub, steppers, tiles and charts (charts get a text summary).
- Respect Reduce Motion everywhere.

---

## 12. Testing
- `packages/shared`: unit tests for every stat in section 3.7 using the seed data and the reference table (must match exactly), including the "winner not derived from score" cases (matches 22, 30, 31).
- API: integration tests with a test Postgres (testcontainers). Cover the PIN guard, match numbering under concurrent saves, idempotency, season close in a transaction, list replace with soft-deactivate, and image upload resize.
- App: component tests for the picker rules (no history shown, auto-open of the other side) and the face-off save enablement. One Maestro (or Detox) end-to-end flow: spin → face-off → pick heroes → kills → winner → save → appears in History and Stats.

---

## 13. Milestones (do in order)
1. **Monorepo + shared package**: types, zod schemas, the `GameDefinition` type and `games/mlbb.ts`, stats functions, unit tests against the reference values.
2. **API + DB**: the multi-game schema (section 5) and migrations, seed/import (Appendices A and B), read endpoints, write endpoints with PIN, SSE, Docker Compose with Caddy. Deploy to our server.
3. **App shell**: Expo Router tabs, league switcher in the header (one league for now), theme tokens, fonts, header, sync dot, React Query + MMKV, settings for server URL and PIN.
4. **Play**: season strip, tonight chips, wheel with animation and haptics, result and buttons. One-screen check.
5. **Face-off + picker + save**: plates, bottom-sheet picker, steppers, winner, save, undo, offline queue.
6. **History**: list, search, season picker, edit and delete.
7. **Stats**: podium, headline numbers, player cards, race chart with scrub, rivalries, role heat grid, hero bars, season picker.
8. **Settings**: players and roles editor, close season, photos, hero pictures, CSV export.
9. **Polish**: Reduce Motion, accessibility labels, empty states (new season with 0 matches, 1 player selected), small-screen pass, app icon and splash (gold "A" mark on #080B18, wordmark "Arena").
10. **MLBB connector** (section 10.3), the first `GameConnector`: capture endpoints (step 1, done by a person), build `apps/api/src/mlbb`, DB additions, link / fill-from-game / import / portraits, security rules, acceptance checks.
11. **Game #2 readiness check**: add a throwaway test game definition with 5 characters and no connector, create a league for it, play a match end to end, then delete it. No screen should need code changes.
12. **Ship**: EAS Build for internal distribution (TestFlight / Android internal track or APK), with OTA updates through EAS Update.

### Acceptance checklist
- [ ] Imported season shows Rauf 21–8, Arsalan 14–18, Abdaal 11–20 and the head to head values from 3.7.
- [ ] Spin to saved match takes under 30 seconds and needs no scrolling on the Play screen.
- [ ] A match saved on phone A appears on phone B within 2 seconds (SSE).
- [ ] No player name is ever coloured in the UI; the winner is gold.
- [ ] The picker shows no pick history.
- [ ] Closing a season keeps the old one viewable and starts at Match 1.
- [ ] A new player or role added in Settings appears on the wheel, picker, stats and history without an app update.
- [ ] A second league (even of the same game) can be created and switched to; its data never mixes with Seven Sins.

---

## 14. Ideas parked for later
- Fair draw (weight the least-played pairs).
- Rematch button after saving.
- Night recap card (tonight's results, player of the night, streaks), shareable as an image.
- Streak flame badge at 3+ wins in a row.
- Read the result screenshot automatically (OCR on score, kills and BattleID) to prefill the match.

---
## Appendix A: Current season matches to import (`seed/mlbb/matches.csv`)

Season "Season 1", 46 matches. Kills are each side's kills; the winner is recorded, not derived (see matches 22, 30 and 31). Match 44–46 heroes were read from result screenshots: Moskov, Clint, Minsitthar and Xavier are confident; **Julian (45) and Vale (46) are best guesses, so confirm them**. BattleIDs: 44 = 495043812143576675, 45 = 495691682190375505, 46 = 496228020526431626.

```csv
match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills
1,Marksman,Rauf,Ixia,Abdaal,Popol and Kupa,Rauf,2,0
2,Tank,Abdaal,Baxia,Rauf,Esmeralda,Rauf,0,2
3,Marksman,Arsalan,Edith,Rauf,Karrie,Rauf,1,3
4,Mage,Rauf,Kagura,Arsalan,Gord,Rauf,2,0
5,Support,Rauf,Rafaela,Abdaal,Kaja,Rauf,1,0
6,Marksman,Arsalan,Natan,Rauf,Karrie,Rauf,0,2
7,Fighter,Rauf,Jawhead,Arsalan,Sora,Arsalan,0,3
8,Assassin,Rauf,Selena,Abdaal,Lesley,Rauf,3,0
9,Marksman,Abdaal,Lesley,Rauf,Wanwan,Abdaal,3,2
10,Mage,Rauf,Julian,Abdaal,Kadita,Rauf,3,0
11,Tank,Abdaal,Belerick,Rauf,Esmeralda,Rauf,0,2
12,Mage,Abdaal,Novaria,Arsalan,Eudora,Abdaal,3,1
13,Mage,Abdaal,Xavier,Arsalan,Eudora,Abdaal,3,0
14,Mage,Arsalan,Nana,Abdaal,Selena,Abdaal,1,3
15,Mage,Arsalan,Vale,Abdaal,Chang'e,Abdaal,0,3
16,Marksman,Abdaal,Brody,Arsalan,Brody,Arsalan,1,3
17,Fighter,Rauf,Zilong,Abdaal,Bane,Rauf,3,0
18,Assassin,Rauf,Yi Sun-shin,Abdaal,Sora,Rauf,3,0
19,Fighter,Abdaal,Ruby,Rauf,Yu Zhong,Rauf,0,3
20,Marksman,Arsalan,Clint,Rauf,Popol and Kupa,Rauf,0,2
21,Fighter,Arsalan,Leomord,Rauf,X.Borg,Rauf,0,2
22,Marksman,Rauf,Miya,Arsalan,Brody,Rauf,1,1
23,Fighter,Rauf,Thamuz,Arsalan,Martis,Rauf,2,1
24,Mage,Abdaal,Selena,Rauf,Selena,Rauf,2,3
25,Marksman,Arsalan,Granger,Rauf,Yi Sun-shin,Rauf,0,1
26,Marksman,Abdaal,Brody,Arsalan,Brody,Abdaal,3,1
27,Assassin,Abdaal,Zilong,Arsalan,Joy,Abdaal,3,0
28,Mage,Arsalan,Odette,Abdaal,Zetian,Arsalan,3,1
29,Marksman,Arsalan,Hanabi,Abdaal,Granger,Arsalan,1,0
30,Tank,Abdaal,Terizla,Arsalan,Barats,Arsalan,0,0
31,Marksman,Abdaal,Clint,Arsalan,Brody,Arsalan,2,2
32,Assassin,Arsalan,Julian,Abdaal,Benedetta,Arsalan,3,0
33,Support,Arsalan,Carmilla,Abdaal,Carmilla,Arsalan,1,0
34,Fighter,Arsalan,Thamuz,Rauf,Terizla,Arsalan,2,1
35,Marksman,Arsalan,Layla,Rauf,Popol and Kupa,Rauf,0,3
36,Fighter,Arsalan,Silvanna,Abdaal,Freya,Arsalan,3,0
37,Marksman,Arsalan,Hanabi,Abdaal,Hanabi,Abdaal,1,3
38,Assassin,Arsalan,Joy,Rauf,Aamon,Arsalan,3,1
39,Mage,Arsalan,Kagura,Abdaal,Chang'e,Abdaal,0,3
40,Mage,Arsalan,Odette,Rauf,Esmeralda,Rauf,0,3
41,Marksman,Arsalan,Ixia,Abdaal,Lesley,Arsalan,2,1
42,Assassin,Arsalan,Julian,Rauf,Yi Sun-shin,Arsalan,2,0
43,Marksman,Arsalan,Brody,Rauf,Granger,Arsalan,3,1
44,Marksman,Abdaal,Moskov,Rauf,Clint,Rauf,1,3
45,Fighter,Abdaal,Minsitthar,Rauf,Julian,Abdaal,2,0
46,Mage,Abdaal,Xavier,Rauf,Vale,Abdaal,2,0
```

## Appendix B: Heroes and primary roles (`seed/mlbb/heroes.csv`)

133 heroes, primary role from a 2026 hero list (Joytify, MLBB Heroes List S42). Names use the official spelling (e.g. "Chang'e", "X.Borg", "Popol and Kupa", "Yi Sun-shin").

```csv
name,role
Aamon,Assassin
Akai,Tank
Aldous,Fighter
Alice,Mage
Alpha,Fighter
Alucard,Fighter
Angela,Support
Argus,Fighter
Arlott,Fighter
Atlas,Tank
Aulus,Fighter
Aurora,Mage
Badang,Fighter
Balmond,Fighter
Bane,Fighter
Barats,Tank
Baxia,Tank
Beatrix,Marksman
Belerick,Tank
Benedetta,Assassin
Brody,Marksman
Bruno,Marksman
Carmilla,Support
Cecilion,Mage
Chang'e,Mage
Chip,Support
Chou,Fighter
Cici,Fighter
Claude,Marksman
Clint,Marksman
Cyclops,Mage
Diggie,Support
Dyrroth,Fighter
Edith,Tank
Esmeralda,Mage
Estes,Support
Eudora,Mage
Fanny,Assassin
Faramis,Support
Floryn,Support
Franco,Tank
Fredrinn,Fighter
Freya,Fighter
Gatotkaca,Tank
Gloo,Tank
Gord,Mage
Granger,Marksman
Grock,Tank
Guinevere,Fighter
Gusion,Assassin
Hanabi,Marksman
Hanzo,Assassin
Harith,Mage
Harley,Assassin
Hayabusa,Assassin
Helcurt,Assassin
Hilda,Fighter
Hirara,Assassin
Hylos,Tank
Irithel,Marksman
Ixia,Marksman
Jawhead,Fighter
Johnson,Tank
Joy,Assassin
Julian,Fighter
Kadita,Mage
Kagura,Mage
Kaja,Support
Kalea,Support
Karina,Assassin
Karrie,Marksman
Khaleed,Fighter
Khufra,Tank
Kimmy,Marksman
Lancelot,Assassin
Lapu-Lapu,Fighter
Layla,Marksman
Leomord,Fighter
Lesley,Marksman
Ling,Assassin
Lolita,Support
Lukas,Fighter
Lunox,Mage
Luo Yi,Mage
Lylia,Mage
Marcel,Support
Martis,Fighter
Masha,Fighter
Mathilda,Support
Melissa,Marksman
Minotaur,Tank
Minsitthar,Fighter
Miya,Marksman
Moskov,Marksman
Nana,Mage
Natalia,Assassin
Natan,Marksman
Nolan,Assassin
Novaria,Mage
Obsidia,Marksman
Odette,Mage
Paquito,Fighter
Pharsa,Mage
Phoveus,Fighter
Popol and Kupa,Marksman
Rafaela,Support
Roger,Fighter
Ruby,Fighter
Saber,Assassin
Selena,Assassin
Silvanna,Fighter
Sora,Fighter
Sun,Fighter
Suyou,Assassin
Terizla,Fighter
Thamuz,Fighter
Tigreal,Tank
Uranus,Tank
Vale,Mage
Valentina,Mage
Valir,Mage
Vexana,Mage
Wanwan,Marksman
Xavier,Mage
X.Borg,Fighter
Yi Sun-shin,Assassin
Yin,Fighter
Yu Zhong,Fighter
Yve,Mage
Zetian,Mage
Zhask,Mage
Zhuxin,Mage
Zilong,Fighter
```
