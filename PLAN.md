# Arena: build plan (v2)

**Arena** is a place for friends to track their games against each other, across **multiple games**. Each player can **connect one account per game** (their MLBB account, later Fortnite and others) (MLBB first, others later), and Arena keeps leagues, seasons, head-to-heads and stats for every game in one app.

**The first game is Mobile Legends: Bang Bang (MLBB).** The first league is **Seven Sins**, our MLBB 1v1 league (Abdaal, Rauf, Arsalan). Everything is designed so that adding a second game means a new *game definition* plus an optional *connector*, not a rewrite (section 1.1).

Players spin a wheel to draw who plays whom and in which role. They face off on a versus screen, lock in heroes, record kills and the winner, and the app keeps season stats.

This file is the complete brief. v2 replaces the original plan (`PLAN-v1-original.md`, kept for history) with the decisions made on 2026-12-11:

- Spring Boot 4 + Java 21 API
- The existing Postgres on the portfolio VPS
- One mixed monorepo
- Real user accounts with one admin
- A single release with everything, including the MLBB connector

Work through the milestones in section 14 in order.

---

## 0. What changed from v1

| Topic | v1 | v2 |
|---|---|---|
| API | Fastify + Node + TypeScript | **Spring Boot 4.2.x + Java 21**, Maven wrapper, Flyway, springdoc-openapi |
| Validation / shared types | zod schemas shared with the app | Bean Validation on Java records; **OpenAPI spec → generated TypeScript client** for the app |
| Database | New Postgres in our own Compose | **Existing Postgres 17.9** (`portfolio_db` container on the portfolio VPS), new database `arena` with its own user |
| Hosting | Caddy in our Compose | **`arena.abdaalrana.com`** behind the VPS's Nginx (Cloudflare in front): the web app at `/`, the API under **`/api`** (user decision 2026-12-11; Nginx strips the prefix, so the API still serves `/v1/...`); same GitHub Actions → Docker Hub → SSH deploy as Portfolio-Core-Api |
| Repo | pnpm monorepo | **One mixed repo**: `api/` (Maven) + `apps/mobile/` + `packages/shared/` (pnpm workspace for the JS side) |
| Auth | No accounts, shared league PIN | **Username + password accounts**, created by the admin. One account per player, one global admin. **No PIN.** Guests can read |
| Undo | Soft delete; the number stays taken | Undo within 10 s **hard-deletes**, so the next save reuses the number |
| Hot streak | Unclear (said "longest", defined "current") | **Both**: current streak as the headline, season best underneath |
| Official hero portraits | Contradictory | **Downloaded and cached on our server** by the connector; served to signed-in users only |
| Match numbering SQL | `select max(...) ... for update` (Postgres rejects this) | Lock the season row, then read the max (section 5.2) |
| BattleID uniqueness | Per season | **Per league** |
| Timestamps | `timestamptz` | `timestamptz`, **JVM and Hibernate pinned to UTC**. This avoids the naive-timestamp problem that forced Portfolio-Core-Api to pin `TZ=Asia/Bahrain` |
| Release | 12 milestones with an MVP cut suggested | **Everything ships together** (section 14) |
| Design | Night indigo + gold, podium, rings, race chart, chips everywhere | **"Scorecard"** (section 9): minimal, dark first, restrained radii (6 / 10), lucide icons, icon-only secondary buttons, Spin setup sheet, left-vs-right Face-off, quieter Stats. Approved 2026-12-11 |
| Players vs logins | `people` (players) and `users` (logins) linked 1:1 | **One `users` table**: a user is the player, the login is optional (Flyway V2, milestone 4b) |
| Game accounts | One per person per game | One per **user** per game (one MLBB, one Fortnite, ...) |
| Multiple games | One set of screens driven by a game definition | **Shared core + one module per game** with its own match model, stats and screens (section 1.1). MLBB is module #1 |
| Uploads | Player photos and hero pictures | **Player photos only (user decision 2026-12-17):** the phone crops and resizes to 512 px, the server re-encodes it to a JPEG (nothing hidden in the file survives) and keeps it in `user_photos`; served signed-in only. No other uploads; hero portraits come from the connector's monthly sync |
| Sync dot | Green/grey/red dot in the header | Removed; an offline note appears in History only while offline |

---

## 1. Decisions at a glance

| Topic | Decision |
|---|---|
| Client | React Native with Expo (managed workflow), TypeScript strict, Expo Router |
| Bottom sheets | `@gorhom/bottom-sheet` everywhere a sheet is used (hero picker, edit match, Fill from game, sign-in prompt) |
| Server | Spring Boot 4.2.x, Java 21, Spring MVC with virtual threads, Spring Data JPA, Flyway, Spring Security (JWT), springdoc-openapi |
| Database | PostgreSQL 17.9 on the portfolio VPS: database `arena`, user `arena`. Single source of truth. The Google Sheet is retired; CSV export replaces it |
| API address | `https://arena.abdaalrana.com/api/v1` (the app's `API_URL` is `https://arena.abdaalrana.com/api`) |
| Name | **Arena**. A multi-game app: games → leagues → seasons → matches. MLBB is game #1; Seven Sins is league #1 |
| Arena accounts | Username + password. The admin creates every account and hands over a temporary password that must be changed on first sign-in. Roles: `ADMIN`, `PLAYER`. One account per player; the admin is also a player (Abdaal) |
| Guests | Anyone with the app can view stats and history without signing in. Every write needs an account |
| Game accounts | Each player can link **one account per game** (one MLBB, one Fortnite, ...) through that game's connector. These are *game* accounts, separate from the Arena login |
| Sync | Every phone reads from the API. Live updates over Server-Sent Events (SSE), with polling as fallback |
| Hero art | Official portrait from the connector's monthly sync (signed-in only) → initials on the role colour. No uploads |
| MLBB connector | Our own, inside the Spring API (section 11). No third-party API ever sees a player's Role ID, verification code or session token |
| Theme | **"Scorecard"** (section 9): dark first, flat `#111827` ground, layered surfaces, near-white primary button, amber `#FBBF24` only for the winner. Semantic tokens, so light can come later. Approved canvas: https://claude.ai/artifact/XuB2TkZFY7A5LwWAgQZTM7 |
| Platforms | Android: an installable build (EAS, internal). **iPhone: the web app**, added to the home screen from Safari (user decision 2026-12-11: no $99 Apple account for a friends' app). `build:web` adds the manifest, icon and home-screen tags; tokens live in localStorage on web |
| Release | One release containing every milestone in section 14, distributed through EAS internal builds |

---

## 1.1 Multi-game design (applies to everything below)

**Words we use**

| Generic term (code, DB, API) | MLBB name in the UI | Meaning |
|---|---|---|
| game | Mobile Legends | A supported game, defined by a game definition + optional connector |
| user | player | A friend. Global across games and leagues. Has an **optional login** (username + password); a player without one appears in matches but can't sign in |
| game account | MLBB account | A user's linked account in one game, **at most one per game** (Role ID + Zone ID for MLBB) |
| league | Seven Sins | A friend group playing one game, with its own players, roles and seasons |
| character | hero | What you pick in a match. Per game |
| role | role | A category for the draw wheel (Fighter, Tank…). Per league |
| match | match | One 1v1 result. Belongs to a league season |

**Game definition: one JSON file per game, `games/<gameId>.json`, owned by the server.**

The API loads these files at startup (they are copied into the jar as classpath resources) and serves them through `GET /games` and `GET /leagues/:id/bootstrap`. The app never hard-codes game rules; it reads them from the API and caches them with everything else.

```json
{
  "id": "mlbb",
  "name": "Mobile Legends: Bang Bang",
  "shortName": "MLBB",
  "characterNoun": { "one": "hero", "many": "heroes" },
  "defaultRoles": [
    { "name": "Fighter",  "color": "#E4574A", "icon": "sword" },
    { "name": "Tank",     "color": "#B97A40", "icon": "shield" },
    { "name": "Assassin", "color": "#9B5DE5", "icon": "dagger" },
    { "name": "Mage",     "color": "#4D8DF6", "icon": "wand" },
    { "name": "Marksman", "color": "#E9B23B", "icon": "target" },
    { "name": "Support",  "color": "#3FBF8C", "icon": "heart" }
  ],
  "score": { "label": "kills", "min": 0, "max": 5 },
  "matchRef": { "label": "BattleID", "pattern": "^\\d{15,20}$" },
  "accountFields": [
    { "key": "roleId", "label": "Role ID" },
    { "key": "zoneId", "label": "Zone ID" }
  ],
  "seedCharacters": "seed/mlbb/heroes.csv",
  "connector": "mlbb"
}
```

The shared core reads its game-specific labels from this file: names, account fields for linking, default roles, score range and match-ref format.

**Shared core + one module per game** (decided 2026-12-11). Games differ too much for one set of screens: MLBB is a 1v1 with heroes and a wheel; a party game like Mafia has many players, hidden roles and rounds. So Arena is split:
- **Core (every game):** logins and players (users), game accounts (one per game per user), leagues, league members, seasons, the events log and live updates, admin and Settings, the app shell (tabs, league switcher, sign-in).
- **Game module (per game):** its own match model and tables, its own write and read endpoints, its own stats, and **its own screens** (Play, Face-off-style entry, Stats, History) in the app. The core picks the module from the league's `gameId`.
- **MLBB is module #1**: everything in sections 3.5–3.8, 5 (`matches`, `characters`, `roles`), 8.1–8.5 and 11 is the MLBB module. Its tables and endpoints keep their current names; new games add their own (e.g. `mafia_rounds`) instead of bending the 1v1 `matches` table.
- Code layout: the API keeps core packages (auth, users, leagues, seasons, events) apart from `games/mlbb/...`; the app keeps core screens apart from `apps/mobile/src/games/mlbb/...`. Don't build generic abstractions for games we haven't designed; draw the boundary so the next module can slot in.

**Connector interface (Java), `api/src/main/java/.../connector/GameConnector.java`.** Every game's connector is a Spring bean implementing it. MLBB is the first (section 11).

```java
public interface GameConnector {
    String id();                                                        // "mlbb"
    void startLink(Map<String, String> fields);                         // MLBB: sends the in-game mail code
    LinkResult finishLink(Map<String, String> fields, String code);     // -> encrypted session + profile
    void unlink(EncryptedSession session);
    AccountProfile profile(EncryptedSession session);                   // name, rank, avatarUrl, externalId
    CursorPage<ExternalMatchSummary> recentMatches(EncryptedSession session, String cursor);
    ExternalMatch matchDetail(EncryptedSession session, String ref);    // sides: externalAccountId, characterExternalId, score, won
    default List<ExternalCharacter> syncCharacters() { return List.of(); } // name, role, externalId, imageUrl
}
```

A `ConnectorRegistry` maps game id → bean. A connector is only registered when its feature flag is on (`CONNECTOR_MLBB=on`). The server maps `ExternalMatch` sides to Arena users through their linked game accounts (`game_accounts.external_id`).

**App shape**
- A **league switcher** in the header: tap the league name and pick another league (each shows its game icon). The last used one is remembered. With only one league, it's just a label.
- Every tab (Play, Stats, History, Settings) works on the current league.
- **Settings › My game accounts** (signed in): one row per supported game. "Link" runs that game's connector flow; linked rows show the in-game name, rank and avatar, plus "Unlink".
- **Settings › Admin › Leagues** (admin): create a league (choose a game, name), and add players to it.
- Stats are per league and season. A player's page can later show all their leagues across games side by side.

**Adding game #2 later** = a game definition (`games/<id>.json`), a new game module (its match tables, endpoints, stats and screens, designed for how that game is played), optionally a connector, then a league for it. The core (logins, players, leagues, seasons, live updates, Settings) doesn't change.

---

## 2. Background: what exists today

1. **Google Sheet "MLBB History 1v1"**, which had two original tabs:
   - **MOH**: a different group (John, Rauf, Arsalan), season 42. Not part of this app; leave it out.
   - **Seven Sins**: our group (Abdaal, Rauf, Arsalan). Matches 1–43, plus a stats block.
2. We added the Season Log, Dashboard, Lists and Media tabs. Lists holds players, roles, 133 heroes with roles and the current season name.
3. **Three new matches** (44–46, Abdaal vs Rauf) were added from result screenshots. Julian (45) and Vale (46) are best guesses (Appendix A).
4. **Web app "Arena"** (single `index.html`). It went through these iterations. The behaviour below still holds; where it names visuals (gold, podium, rings, race chart), sections 8 and 9 replace them:
   - The wheel and the Spin button fit on **one phone screen with no scrolling**.
   - **No colour per player** in the UI. Players are neutral; only the **winner gets gold**.
   - **Bottom tab bar**: Play, Stats, History, Settings.
   - Main actions up front; rarely used things (season close, accounts, pictures) live in Settings.
   - Hero picking is fast: a bottom sheet of big tiles opened on the round's role, tap to lock in, then it opens for the other player automatically.
   - **No most-picked heroes or pick history in the picker** (anti-counterpick).
   - No hero bans.
   - Stats are **visual, not tables**: podium, rings, race chart, rivalry bars, role heat grid, hero bars, with animation.
   - Role icons: Fighter = sword, Tank = shield, Assassin = dagger, Mage = wand, Marksman = crosshair, Support = heart with a plus.
   - Players and roles are managed in the app, so a new season or a new player needs no code changes.
   - A season that ends is archived and a fresh one starts, by itself.
   - It opens fast: show cached data instantly, refresh in the background.

---

## 3. Domain rules

### 3.1 Accounts and permissions
- **A user is a player** (decided 2026-12-11: the separate `people` table merges into `users`). A user has a display name (unique, e.g. "Rauf"), a role (`ADMIN` or `PLAYER`), and an **optional login**: a username (3–24 chars, `a-z 0-9 _ .`, stored lowercase) plus a password hash, a `must_change_password` flag and an optional `disabled_at`. A player without a login can be in matches but can't sign in.
- **Bootstrap:** on first start, if no admin exists, the API creates one from `ADMIN_BOOTSTRAP_USERNAME` / `ADMIN_BOOTSTRAP_PASSWORD`, as the player named in `ADMIN_BOOTSTRAP_PERSON` (Abdaal; an existing player with that name gets the login, otherwise one is created, and the seed reuses it by name), with `must_change_password = true`. After that, these env vars are ignored and should be removed.
- **Giving a login (admin only):** pick an existing player (or add a new one), choose a username, and the server generates a 12-character temporary password. It is **shown once** to the admin and never stored in plain text. The new user must change it at first sign-in.
- **Password reset (admin only):** same as creation: a new temporary password, `must_change_password = true`, and all of that user's sessions are revoked.
- **Disable (admin only):** sets `disabled_at` and revokes all sessions. The player and their matches stay.
- There is always at least one enabled admin; the API refuses to disable or demote the last one.

**Permission matrix** (G = guest, P = player, A = admin):

| Action | G | P | A |
|---|---|---|---|
| View leagues, stats, history, seasons, export CSV | ✓ | ✓ | ✓ |
| Spin the wheel | ✓ | ✓ | ✓ |
| Save a match | | ✓ (leagues they're a member of) | ✓ |
| Undo own match within 10 s | | ✓ | ✓ |
| Edit any match / delete any match from History | | | ✓ |
| Change own password | | ✓ | ✓ |
| Link / unlink **own** game account | | ✓ | ✓ |
| Link / unlink **someone else's** game account | | | ✓ |
| See cached official hero portraits | | ✓ | ✓ |
| Players, roles, heroes, leagues, when the season ends | | | ✓ |
| Give / reset / disable logins, revoke sessions | | | ✓ |

### 3.2 Players
- A player (user) has a name and, per league, an `active` flag. No photos: avatars are initials. Removing a player from a league sets `active = false`; their past matches stay and still count in old seasons.
- "Playing tonight" on the Play screen is a temporary subset of active players. Everyone is selected by default; it's kept on the device only.
- Players have **no colour in the UI**. In charts only, each player gets a series colour by their order in the league's player list (section 9.3). It marks who's who and never means winning or losing.

### 3.3 Roles
- Default roles, in this order: Fighter, Tank, Assassin, Mage, Marksman, Support. Each has a colour and an icon (section 9.2).
- Roles are editable by the admin (add, remove, reorder, rename). Every active role is a slice on the wheel. Renaming a role also renames it on that league's past matches, so per-role stats keep adding up.
- A custom role gets a fallback colour from the extra palette, chosen by a stable hash of its name, and a generic icon.
- The **match role is the round's role** drawn by the wheel. It often differs from a hero's own primary role: Julian (Fighter) has been played in Mage and Assassin rounds, Lesley (Marksman) in an Assassin round, Edith (Tank) and Yi Sun-shin (Assassin) in Marksman rounds. Store both `match.role` and `character.primary_role`; never validate one against the other.

### 3.4 Heroes
- 133 heroes with a primary role (`seed/mlbb/heroes.csv`). Seeded on first run. New heroes arrive by themselves every week (3.11); the admin can also add one by hand (API only).
- A hero may be picked by both players in the same match (mirror matches: Brody vs Brody, Hanabi vs Hanabi, Selena vs Selena). No bans, no uniqueness rule.

### 3.5 Matches
Fields: league, season, match number within the season, role, player 1 + hero 1, player 2 + hero 2, kills for each side (0–5 in the UI; any non-negative integer is valid), winner, external ref (BattleID), source, created by, created time.

Rules learned from the real data:
- **The winner is recorded separately and never derived from kills.** There are draws on kills with a declared winner (match 22: 1–1, match 30: 0–0, match 31: 2–2).
- The winner must be player 1 or player 2. Player 1 ≠ player 2.
- Heroes can be blank for old imports (unknown). New matches require both heroes.
- Role can be blank for old imports and connector imports until set. New manual matches always have a role.
- The match number is per season, counting up from 1 in save order, and shown as "Match 47".
- Which player is "player 1" (left side) is random at draw time.
- **Undo** (within 10 s of saving, by the user who saved it): hard-deletes the row, so the next save gets the same number again.
- **Delete from History** (admin, any time): soft delete (`deleted_at`). The number stays taken, which leaves a visible gap and keeps the audit trail.
- Editing or deleting never renumbers other matches.

### 3.6 Seasons
- Exactly one **current** season per league, with a name (e.g. "Season 1").
- **Seasons end by themselves (user decision 2026-12-16; nobody closes one by hand, the admin included).** `seasons.ends_at` (V15) says when. **A season is one calendar month (user decision 2026-12-17):** it ends at midnight starting the 1st, in the league's time zone (`arena.seasons.zone` = `LEAGUE_ZONE`, else `REMINDERS_ZONE`, default Asia/Riyadh; `SeasonCalendar`). One that starts with less than 15 days to go runs to the end of the next month, so none is tiny. Season 2 (started 17 December) ends at the start of 1 February 2027 (V19 moved it from the game's cycle). The game's `seasonCycle` is gone. The Settings › Season endpoint stays for a later need.
- At `ends_at` the `season-ends` job closes the season and starts the next in one transaction: the name's number goes up ("Season 1" → "Season 2"; "Season N+1" when there is none), players, roles and heroes carry over, nothing is deleted. The **season champion** is stored with it (`seasons.champion_user_id`, asked of the game module): most wins, then win rate, then wins against each other, kill difference, kills, the last win. It stays theirs for good and shows in Stats when that season is picked (not in the Hall of Fame: a season isn't an event); **titles don't reset**, they only change hands when somebody wins one (user decision 2026-12-16). Two days before, the league gets a push; when it closes, another. A **live tournament holds the season open** until it has its champion, a tournament announced earlier counts for the season it's played in, and a season nobody played in runs on to the next end. Old seasons stay viewable in Stats and History.
- Season names: letters, digits, spaces and `.'&-` only, 1–40 chars.

### 3.7 The draw (wheel)
- Inputs: the active roles and every unordered pair among tonight's players (3 players → 3 pairs).
- Each spin draws one role uniformly at random and one pair uniformly at random, independently, then randomises which player is on the left.
- **Fair draw (user decision 2026-12-16):** a switch in Spin setup, off by default, kept on this phone. The pair that has met least this season weighs 1 and every extra match makes a pair less likely (1/4, 1/9, 1/16…), never impossible. Roles stay uniform.
- The animation must land on the drawn result (compute the result first, then animate to it). See section 8.1.
- The draw runs on the phone; it needs no server call and works for guests.

### 3.8 Stats definitions (all per season unless noted)
- **Played** = matches the player appears in. **Wins** = matches where they're the winner. **Losses** = played − wins.
- **Win %** = wins / played, one decimal. "–" when played = 0.
- **Kills** = the player's kills summed. **Deaths** = the opponent's kills in those matches. **K/D** = kills / deaths (if deaths = 0, show kills).
- **Standings order**: wins descending, then win % descending; still equal → league order.
- **Leader** = top of the standings, if they've played at least one match.
- **Form** = results in time order; last 10 on cards (oldest left), last 5 where space is tight.
- **Current streak** = consecutive wins counted back from the player's latest match. **Hot streak headline** = the player with the highest current streak (ties: more recent last win first). Hidden when everyone's current streak is 0.
- **Season-best streak** = the longest run of consecutive wins at any point in the season. Shown under the headline ("Best this season: Rauf · 11W"). Ties → league order.
- **Head to head (A vs B)** = wins of A over B and of B over A, in matches between them only.
- **Win % by role** = per player per role: wins / matches in that role, with the match count. "No games" when zero.
- **Signature hero** = the player's most-picked hero (ties alphabetical).
- **Most picked heroes** = picks counted across both sides; wins = picks where that side won. Top 8 by picks, ties alphabetical.
- **Wins to move up** (2026-12-17) = the fewest wins in a row over the player directly above that put you ahead of them by the standings order (both of those matches count for both). 0 is never shown: you'd already be above.
- **Rivalry line** = the first of these that is true: a role one of them has never lost with 3 or more wins ("Abdaal is 0–3 on Mage"); one of them leads matches decided by one kill by 3 or more with the other winning none ("Arsalan wins the close ones"); the one behind overall took 4 or more of the last 6 ("Arsalan took 4 of the last 6"); the one behind overall has more kills ("Abdaal has more kills, 31 to 27"); else "12 played".
- **Record book** (every season): longest win run, most wins where the opponent scored 0, best record in one-kill matches (at least 5 of them; win %, then wins), longest losing run. Ties list everyone who holds it.
- Matches without a role (imports) are skipped in every role stat; unknown heroes are skipped in every hero stat.
- **Not shown (user decision, 2026-12-11):** most played role (roles are drawn at random), best role, season race, total kills. Their functions leave `packages/shared` in the V2 cleanup. K/D is shown only as small text.

**Reference values** for the seeded season (46 matches). Recomputed from `seed/mlbb/matches.csv` on 2026-12-11; they match v1.

| Player | Played | W | L | Win % | Kills | Deaths | K/D | Current streak | Season best |
|---|---|---|---|---|---|---|---|---|---|
| Rauf | 29 | 21 | 8 | 72.4% | 54 | 26 | 2.08 | 0 | 11 |
| Arsalan | 32 | 14 | 18 | 43.8% | 38 | 53 | 0.72 | 3 | 7 |
| Abdaal | 31 | 11 | 20 | 35.5% | 39 | 52 | 0.75 | 2 | 4 |

Head to head: Rauf 11–3 Abdaal; Arsalan 9–8 Abdaal; Rauf 10–5 Arsalan. Most picked hero: Brody (7). Hot streak headline: Arsalan · 3W. Season best: Rauf · 11W.

---

### 3.9 Tournaments and titles (user decisions 2026-12-13)
- **A tournament is played for a title** and is named after it ("The Turtle Crown"). The admin never picks or rerolls the title: the server draws it when the tournament is announced, from the game's **title pool** (`titles`, seeded from `seed/<game>/titles.csv` via `seedTitles` in the game definition; rows are only ever added). **Retired titles** (user decision 2026-12-17; the CSV's `retired` column, `titles.retired_at`, V19) are never drawn again but stay in history: 50 that make no sense here (game modes, items, spells, 5v5 objectives, repeats). A title that is held or was played for is never retired.
- **The Hall of Fame's King (owner 2026-12-19).** There is a King only when one player has won more titles than everyone else ("how is somebody a king if he has one title and another player also has one?"): level at the top, the page says **No King**, "The throne is empty" and who is level, and only you see how many more you need. The King is shown by name alone, in gold across the page: no hero's face (nobody plays one hero) and no photo ("just the name is fine").
- **Titles come back: three new titles, then a title fight (owner 2026-12-19: "we'll have 3 tournaments, then a title fight, then three new tournaments, then a title fight ... so the new power-up cards can start coming in play"; from 2026-12-17 until then they took turns, one and one).** After three tournaments in a row for a new title (cancelled ones and Challenges skipped), the next is a **title fight**: the held title that has gone longest without being on the line comes back, and its holder is its **defender** (entered automatically; the title is on the line). After a title fight, three new titles again: each one never played for in this league; once all have been, any title nobody holds now. A fight's turn with no active holder is a new title, and the fight comes as soon as there is one. **A title is never fought for in the tournament right after it was won** (owner 2026-12-18: its champion doesn't defend straight away). The count runs on across seasons (`TournamentService.fightTurn`, `NEW_BEFORE_A_FIGHT`). The Events tab says "Next up: a title fight" or "Next up: a new title" while none is on (`GET …/tournaments/next`).
- **Power cards (user decisions 2026-12-17; design docs/superpowers/specs/2026-12-17-title-power-cards-design.md, canvas "Arena title powers").** 30 cards (20 at launch; the three spell cards and seven more added 2026-12-18), each tied to one title (`seed/<game>/cards.csv`, `CardPoolSync`, V21 `cards`); kind (luck, rival, role, guard: its colour) and rarity (common, rare, epic, legendary, ghost), shown the way trading cards show it: the name's foil and the art's foil (common plain, rare silver, epic the kind's colour, legendary gold, ghost (Challenge, the rarest) pale; never rainbow). Cards are 228 × 350 (a touch thinner than a Yu-Gi-Oh card, owner 2026-12-18), corners concentric (inner radius = outer − gap). Tapping a card opens it full screen: it flies in, a shine sweeps it, it stands straight and still while the shine passes slowly over it (owner 2026-12-31: a finger must not swivel it, and then the phone's tilt neither: "just keep it static... it looks ugly"; the foil's etched lines lie still over the whole card and only its bright band moves, since the lines used to slide off with the band and stop short across the card), a tap flips it to its back, and an info button says how to get it. Card packs (a card won arrives sealed, torn open) are built on the branch card-packs and parked until the owner settles how they work. **Packs (owner 2026-12-18, replacing the card on the line; V27 `card_packs`, `cards.CardPacks`):** every tournament's **power-up** is its title's card (shown on the tournament as "Power-up: {card}. The champion scratches a pack for it", never whether anyone holds it). When it ends the champion gets a **pack** for it (a champion without a login gives it to the runner-up: the other entrant with a login who won most games in it), with a push "You won a pack". **The card is always inside (owner 2026-12-18: "if you win a title, you get the power up that's linked to it"; the odds by rarity, Common 1 in 2 to Ghost 1 in 10, are gone, and rarity is only how a card looks).** Scratching takes it from whoever holds it (they get a private push). Packs made before that could be duds and stay as they were. Scratching again changes nothing (`GET /v1/me/leagues/{l}/packs`, `POST …/packs/{id}/open`). A Challenge gives no pack. A tournament announced with a card on the line before packs keeps that promise. Its holder still hears privately "Your {card} is on the line" when its title comes up. Later, maybe (owner, after asking the others): packs for every player. **My packs** (Settings › Power cards, one row with how many to scratch): your packs to scratch, then your cards by kind; the icon top right opens every card on its own page. **Light cards (owner 2026-12-18: the page of twenty cards lagged):** grids, lists, the match dial and small spots draw `PowerCardLite` (three drawings instead of seven, nothing animating, parsed once per card, held as one GPU picture), and the cards pages build only the rows on screen; the full card with its gleam, moving foil and twinkle is for looking at one card (the viewer, the scratch reveal). Scratching: the foil over the card, scratched off with a finger as one line drawn on the UI thread (half of it and the rest falls away), or "Scratch it all". A card's info says two things: where it comes from ("Win {title} and scratch its pack.") and its odds. No limit on how many you hold. **Nobody knows anyone else's cards:** the deck (`GET /v1/leagues/{id}/cards`) never says who holds what; yours come from `GET /v1/me/cards?leagueId=`, shown only to you (Settings › Power cards › My power cards). At launch, a title held since before the deck existed gave its holder the card (Abdaal: Rampage). **Playing cards (phase 4, V22 `card_plays`):** in a live tournament game, until both heroes are in (see "Cards are open until both heroes are in" below; until 2026-12-18 only before you picked your own), you play one card a game from the cards button on your Your turn card (`GET /v1/me/leagues/{l}/series/{s}/cards`, `POST …/cards/{key}/play`). Cooldowns: tournament, season, week, final, title fight. **Unbroken, in place of Recharge (owner 2026-12-18: he didn't want a card that recharges your other cards; V29 renames the card, same id, title and holder; legendary):** **from your cards in a match, and only there** (owner 2026-12-19: "Unbroken is specifically for a tournament, when you're inside a tournament"; until then it was used from My power cards; `OutsidePower.inMatch`, `PlayDto.inMatch`; it isn't your card for that game, so the card it brings back can be played in the same game), it brings back a card of yours that a defence stopped (a Ward blocked it, or Freeze or Mirror answered it) in a tournament that's still on; a card that did what it does stays spent. Once per season. **One class per card (owner decision 2026-12-18; docs/superpowers/specs/2026-12-18-card-powers-structure.md):** every card in the deck has one power class, found by its key (`cards.power.CardPowers`; `CardPowersTest` fails on a card without one or a class without its card). A power is played in a game (`GamePower`: who it lands on, what you choose, its own rule, what it does), as an answer (`AnswerPower`: Freeze, Mirror) or outside a game (`OutsidePower`: its question and choices: Unbroken, Challenge). Core `cards.CardPlays` owns the rules every card shares and never names a card; cards for every game are in `cards.powers`, MLBB's in `games.mlbb.cards.powers` (shared logic in shallow base classes: blind picks, re-deals, bigger hands, role changes); cards that keep acting on the hands (Peek, Taunt) are MLBB `HandRule`s. The deck tells the app how each card is played (`play`: timing, target, choose, prompt) and its odds (`oneIn`), so the app never names a card either. **A new card is one row in the card list, one class and one emblem drawing.** Cards on the opponent (Peek, Steal, Sabotage, Copycat, Swap, Taunt, Call the role, Veto) land full screen on them with a push; they answer with Freeze (undo it) or Mirror (undo it and play it back; not the role cards) before they pick (`POST …/card-plays/{id}/respond`), and a Ward stops the next one. Steal, Copycat and Sabotage choose blind from the heroes they haven't picked; Swap, Call the role and Veto clear both picks. Peek shows their hand, never their pick; Taunt makes them pick first and then shows you their hero. Redo wipes the last game you lost in a best-of match (same role, new hands); Shield puts a defender one win up at the start of a best-of match (never to a win outright). Every card played is in its match's history, game by game (the played match's sheet, from `GET /v1/leagues/{l}/tournaments/{t}/card-plays`; owner 2026-12-18: not on the tournament's overview), never a hero a blind card took. **Card effects (V26 `card_effects`, owner 2026-12-18):** every power writes down what it changed as it acts (`cards.power.Effects`: a hero taken from or added to whose hand, hands swapped, a hand seen, picks first, a role, a game wiped, a head start, a Ward, a card undone or recharged, a title challenged), one row per change, stored with the play. Private: it names the hero a blind card took, so nothing shows it to players; it's the record later cards and stats read. **The spell cards (owner 2026-12-18; V31 `card_effects.detail`):** three cards act inside Mobile Legends itself, on the battle spell each player takes (`games.mlbb.cards.BattleSpells`, the game's twelve). **Spell Ban** (rare, The Battle Spell Belt): your opponent can't take the spell you name this game. **Edict** (epic, The Execute Edict): you choose the spell your opponent takes, any of the twelve, also a near-useless one (owner: that's what makes it epic). **Twin Spell** (rare, Flameshot Royalty): both of you take the spell you name. Each once per tournament, played on the opponent (so it waits for their answer, a Ward stops it, Freeze cancels it); whoever played it names the spell once it's through, on a wheel in a small bottom sheet, each spell with its icon (owner 2026-12-18: like a phone's own picker, not a tall list; `ui/Wheel`, in a `Sheet` with `fixed`; a card's own options: `GamePower.Choose.OPTION`, `options`, `PlayRequest.option`). Mirror bounces a Spell Ban or an Edict back before its spell is named, and **whoever mirrored it names the spell** (owner 2026-12-19: "if somebody is mirroring it, Rauf has to select"; until then chance drew it): the Mirror waits in `choosing` with the wheel, the rule lands once they've named it, and they can't lock in before (`AnswerPower.Answer.asks`, `PlayResultDto.choiceCardId`). A mirrored blind card (Steal, Sabotage, Copycat, Gauntlet) still points at a face-down hero by chance, blind as it is; Twin Spell is a rule for both and can't be bounced. Arena can't see the game, so the rule is shown to both players at the bottom of that player's half of the match page, just above the heroes, with the spell's icon ("Can't take Flicker", "Must take Execute"; `SeriesCardsDto.rules`, `games/mlbb/spells/SpellIcon`) until the game is saved, and **whoever breaks it loses that game** (owner 2026-12-18): the players record it that way, the scoreboard shows each player's spell, and the admin settles a dispute by editing the result. **The newest spell card wins** (my call): being made to take a spell replaces what you had to take and lifts a ban on it; a ban on the spell you had to take frees you from taking it. So Twin Spell answers an Edict that's already through. A rule is for its game only. **Spell icons (owner 2026-12-18; V32 `mlbb_spell_icons`, `SpellIcons`):** the game's own icons, kept like hero portraits: `MLBB_SPELL_ICONS` in the server .env lists an address for each spell (their host must be in `MLBB_PORTRAIT_HOSTS`), the server downloads a new or changed one once at start, and `GET /v1/mlbb/spell-icons/{name}` serves it to signed-in users only. Nothing of the game's art is in the repository; without an icon the app draws a plain spark. **Seven more cards (owner 2026-12-18).** **Answers to a card your opponent plays on themselves** (his rule: every card needs its own counter, and Freeze must not stop everything; "answer after"): a card you play on yourself that can be answered **waits for your opponent's answer before it acts, exactly as a card played on them does** (owner 2026-12-19, after the first build let it act at once and be undone: "Rampage didn't wait for Rauf's response ... when waiting for a respond, don't give me the power-up effect"). It lands on them with Respond and Let it go; they answer it with their one card of the game, let it go, or lock in; it waits whether or not they hold an answer, so nobody learns what they hold (`AnswerPower.on() = THEIR_OWN`, `IncomingDto.answerable`). **Deny** (rare, The Silent Blade) cancels it; **Switcheroo** (epic, The Buff Thief) makes it land on you instead; **Leech** (rare, The Blood Wings Badge) gives you the same and theirs stands. Only the cards that change your own hand can be answered, so only they wait (`GamePower.answerable`: Reroll, Clutch, Fourth card, Rampage, Second wind, Underdog); Redo, Shield, Ward and Last Stand act at once as before. Deny and Switcheroo stop the card before it acts; with Leech it goes through for them too. Switcheroo and Leech can't be played when the card would do nothing for you. **Gauntlet** (epic, The Iron Gauntlet): you point, blind, at one of the heroes your opponent hasn't picked and that's the one they play; the rest of their hand is gone. **Dead Weight** (common, The Brawl Belt): your opponent's first buy is a Power Crystal, kept to the end; a rule inside the game like the spell cards (shown with them at the bottom of their half, break it and you lose the game), beside whatever the spell cards say. **Underdog** (common, The Underdog's Crown): played while you're behind in a match of more than one game, a fourth hero this game and in every later game of the match you start behind. **Last Stand** (legendary, The Final Stand, once per season): one loss from losing the match, win this game and it counts as two (`LastStandRule`: one more win on the match's head start while that game stands and you won it; taken back if the game is removed or its winner changes). Their seven titles are back from retirement, each with a border. **Your cards in a match (owner 2026-12-19).** The list is where you read your cards: each row shows the card's whole description without its "Once per..." sentence, and how often it can be played is a small icon beside the name (trophy: tournament, calendar: season, flag: a final, crown: every title fight, flame: used up; `core/cards/limits.ts`). The card you've picked is ticked on its own picture. A card you can't play because something it needs isn't there shows a **lock** on its picture, and tapping it opens the reason under it; an answer card that only waits for a card to answer has no lock and no "Play it when..." line (its colour says what it is: red attacks, blue defends, green changes the game for both, purple helps your own hand). Redo's texts say "round" for a game of a best-of match (owner: "a round makes much more sense"). **Challenge (redone 2026-12-18, V30; before that, phase 5: a best of 3 for the holder's title only, with a rematch for a dethroned holder).** From My power cards, "Use Challenge" picks a title another active member holds and calls them out (`GET /v1/me/leagues/{l}/cards/challenge/choices`, `POST …/cards/challenge/use`, as any card used outside a game). It is a tournament of format `challenge`: one match, **best of 5**, the challenger against the holder, who defends and can't back out; a role drawn for every game, hands dealt and picked blind. **Both titles are on the line (owner: "I need to put something on my line as well"):** the holder's (the tournament's title) and one of the challenger's (`stake_title_id`), **never the Challenge card's own title** (owner 2026-12-18: its card is used up by the Challenge, so the holder would win a title with nothing in it; "we need to give the person who's defending some kind of benefit ... it needs to be a double-edged sword"), and **the holder picks which** (`POST /v1/leagues/{l}/tournaments/{id}/stake`; on the Events tab and the Challenge's page, a Challenges card with Pick and a bottom sheet of the challenger's titles). With one title to pick from nothing is asked and it's live at once; otherwise it waits (`announced`, no match yet) for the holder, and after a day Arena draws one (`stake_due_at`, the job `TournamentService.drawStake`). The winner holds both, **and the title they took comes with its power card** (owner 2026-12-18: the challenger takes the holder's title and card, the holder who wins takes the challenger's): a pack for that title, theirs to scratch (`CardPacks.makeForWinner`; a winner without a login gets none). **No other title, no Challenge:** the card can't be played by someone who holds no title besides the card's own ("You need another title to put on the line."). **It runs beside whatever is open** (the one-open-tournament rule and its index don't count Challenges); a title being played for in an open tournament can't be part of one, on either side; a tournament never draws a title that's on the line in a Challenge; a player is in one Challenge at a time. **Played without cards (owner: "everything is just proper raw"):** no card can be played or answered in it, and the match page has no cards button. **The card is used up:** playing it takes it out of your cards (cooldown `once`), and nobody holds it until it comes out of its title's pack again; a Challenge called off by the admin (or one whose challenger has no title left when the stake is drawn) gives it back. **No rematch** (`title_rematches` is no longer written or read; the endpoints and the Events strip are gone): both risked a title, so the result stands. A Challenge isn't a turn between title fights and new titles, isn't "the format just played", and schedules no next tournament (one that fell due while it was live is announced when it ends).
- **Power cards, the rules as settled on 2026-12-30 (owner; these replace what the bullet above says where they differ).**
  - **Three groups, each with its own defences** (`GamePower.Target`): a card played **on your opponent** (red) is stopped by Ward, Freeze or Mirror; a card played **on your own hand** (Reroll, Clutch, Fourth card, Rampage, Underdog, Second wind) is answered by Deny, Switcheroo or Leech; a card played **on the game or the match for both of you** (green, "Rule": Veto, Call the role, Twin Spell, Last Stand, Redo, Shield) is stopped **only by Overrule** (new, The Obsidian Throne): no Ward, no Freeze, no Mirror. The owner: Last Stand is "either you get it or me get it ... a double-edged sword. Same thing for Veto". Deny never cancels Last Stand. Every card another player can answer waits for that answer before it acts; a card of the third group waits too.
  - **One attack, one defence, and it is over:** a defence is never answered. Cards that cancel a defence come only if chains are ever added.
  - **Declare first:** a card that names a role or a battle spell (Call the role, Spell Ban, Edict, Twin Spell) is declared as it is played (`GamePower.declares`; the server refuses the play without it), the other player sees what was declared while the card waits, and it then acts as declared. A card that points at a face-down hero (Steal, Sabotage, Copycat, Gauntlet) is pointed after it has landed, as before. **A Mirror sends a card back as it was declared** (you name Arrival for them, they Mirror it, you take Arrival); this replaces "whoever mirrors names the spell" (2026-12-19).
  - **The card dictionary** (the words card texts use, one meaning each): **Kill** (you kill your opponent once), **Round** (one game; won with three kills or by taking the turret), **Match** (best of 1, 3 or 5 rounds), **Life** (Lucky Lives only: every kill on you costs one). **Declare** (you choose as you play the card), **When it lands** (you choose after the other player has let it through), **Cancel** (the card does nothing and is used up), **Bounce** (it comes back at whoever played it, as declared). A card never says a bare "win".
  - **The look, the "poster" card (owner decisions 2026-12-31; it replaces the steel card of 2026-12-30, which friends found "a bit bland compared to how it was before"):** 220 × 350 (it was 228 wide: "the width of the card needs to be less"), square corners, the frame in the kind's own colour again. The picture takes the whole card. Along the bottom lies a dark slab with a slanted top edge and a line of the kind's colour on it; the name stands large and white along that edge (42 at most since the same day, and no wider than 85% of the picture: "dial down the title"), and the slab holds the card's words, set in **Figtree** (his pick for "a smooth font"; the only place it is used). There is no type line and nothing in the top corner: the kind is its sign, large and faint behind the words, in one pale colour on every card ("the watermark of the type"). The signs are new (he hated the clover, sword, arrows and shield): a horseshoe for Luck, a dagger for Rival, the scales for Rule, a tower for Guard. The title is fine print on the bottom edge ("like the copyright thing on Yu-Gi-Oh"). A small card (lists, the library) is four drawings: its picture, foil and frame are one. It is drawn at the size it is shown, not at the design's 220 × 350 and shrunk, and without the two faintest layers over the whole card (the dots, the darkened corners): Android paints a drawing pixel by pixel on the processor before showing it, and with the picture now the whole card the library dropped frames (measured in the Android app on the emulator, scrolling the library: the slowest twentieth of frames took 120 to 150 ms, now about 50 to 60; the card looked at keeps everything). **Three levels of rarity**, told only by the art: Standard (common and rare joined: a silver sheen), Epic, Legendary (Challenge with it); `rarity` in the data is unchanged, `finishOf` maps it.
  - **Thirteen new cards (2026-12-30), 43 in the deck.** Each brings a retired title back, with a frame and an animated border (`tools/borders`: Wrath and Lust are new colours of the Sin border, the rest colour turns of existing designs). On your opponent: **Shuffle** (The Spin Doctor; their hand is dealt again), **Old Wounds** (Crown of Wrath; dealt again from heroes they have lost with this season), **Shutdown** (Shutdown Specialist; you declare a role and their hand is dealt from it), **Tempt** (Crown of Lust; a hero each way, blind; no Mirror), **Payback** (Grandmaster of Grudges; the last card they played on you this match, on them, as they declared it; no Mirror), **Discard** (First Blood Baron; Rauf's idea). On your own hand: **Keep** (Keeper of the Lord Pit; keep the hero you choose as you play it, draw the rest again), **Decider** (Late Game Legend; five heroes in a match's deciding round). On the game for both: **All In** (The Blade of Despair; the round counts double for whoever wins it, best-of matches only, `AllInRule`), **Sudden Death** (The Executioner; Rauf's idea). Defences: **Overrule** (The Obsidian Throne; cancels a card played on the game for both), **Purify** (The Purify Prize; cancels a battle spell card or an item card played on you), **Revive** (The Immortality Shard; cancels a card that takes a hero out of your hand). Purify and Revive are played as the answer, like Freeze; they overlap Freeze on purpose (owner: every card exists once, so the same kind of defence sits under more than one title and moves between players).
  - **Cards counted in kills (owner 2026-12-30).** Discard: "You start this round with one kill." Sudden Death: "This round ends at the first kill." Arena can't see the game, so both are rules shown to both players on the match page, as the spell rules are, and **the game is played to its end either way; the round is recorded as the card makes it** (owner: "even though the score was 3-2 ... we'll update the match history as that"). Rauf's other life-only cards (Lifeline, Ghost Life, Snatch, Equalise, Pick the Bench, Overtime) were dropped: the owner wants no card that works in one tournament only.
  - **The library** (Power cards): every card exists once, so a card somebody else holds is drained of colour and stamped "Taken", never by whom (`CardDto.taken`). A card of yours carries a faint steel crown in the picture's top corner (the owner: no "Yours" tag, "a crown watermark"; it sat under the text until the kind's sign took that place, 2026-12-31).
- **The match page is the one place for a match (owner 2026-12-18).** Pick, Change and Play on a Your turn card all open the match page (the fight poster); there is no pick sheet and no other pick screen. Before both heroes are in, the page shows your hand under the fight (tap one and its painting stands in your half; the other half says Not yet or Locked in, with their hand after a Peek and their hero after a Taunt), and at the bottom your power cards button beside Lock in (as spin again sits beside Face-off). The round ("Grand final · Game 1 · Tank") is in the header; the middle keeps only the title played for, the VS and the score of this match so far (head to head for a wheel match); no record line under the names. The role's diagonal is even: as far from the right edge at the top (64%) as from the left edge at the bottom (36%). When both are in, the smoke parts on the fight and Start is as before. A tournament match follows its series' role, so a card that changes the role changes the page. **Your cards open in a bottom sheet** (the dial you swiped is gone): one row a card, the ones you can play first, the rest dimmed with why; tap one, choose what it asks for under it, and Play in the sheet's footer. The Your turn card has no cards button; a card played on you still lands full screen wherever you are (only on the screen in front). **You see every card your opponent plays (owner 2026-12-18)**, also one they play on themselves (a Reroll), so a card that can answer it, now or later, gets its chance: it lands full screen with Respond or Let it go when one of your cards can answer it, and OK otherwise (`opponentPlay` in the game's cards, in the words the feed uses). **A card played on the other player waits for their answer (owner 2026-12-18; V28: state `pending`, `request`).** It does nothing until they let it go (`POST …/card-plays/{id}/let-go`), lock in their hero (which lets it through first), or answer it with Freeze or Mirror, which stops it before it ever acts (no undo any more). It always waits, also when they hold nothing that can answer, so nobody learns what the other holds; it waits as long as it takes. It acts at once only when they can't answer anyway: they have no login; a Ward still stops it on the spot. **Cards are open until both heroes are in (owner 2026-12-18: "don't limit yourself with the concept of locking in ... once a match starts, you can't").** Locking in your own hero doesn't close your cards: you can still play one, and that takes your lock-in back, so you pick again once the card is done (a card of yours never hangs over set heroes); and a card played on you still waits for your answer, so Freeze and Mirror work after you've locked in (your pick stays). Once both heroes are in they're shown and set, the game is on, and no card can be played or answered ("Both heroes are in."). The card texts say nothing about locking in any more ("Once per tournament."; Freeze: "Cancel a card played on you."), except Taunt, whose effect it is. **Second wind draws its hero (owner 2026-12-18):** you never choose which played hero comes back. It's drawn at random from the ones of this game's role (first or second role) that aren't in your hand, or from all the heroes you've played in the tournament when none is of that role. **Redo is a double-edged sword (owner 2026-12-18: "it's kind of broken" as a free replay):** the game you lost is wiped and played again, and the replay decides what becomes of it. Win the replay and the loss stays gone (1–0 your way); lose it and the wiped game counts again, so both count (2–0 against you). Until the replay is saved it stays wiped, and if the replay is undone, deleted or its winner fixed, the wiped game follows (`RedoRule.settle`, asked whenever a game of a tournament match is saved, changed or removed, before the bracket is brought up to date; the wiped game is a soft-deleted match, so bringing it back keeps its number). While it waits, whoever played it can't lock in ("Waiting for Rauf's answer.") and sees their card with "Waiting for Rauf." and no button; whoever it's on gets it full screen with nothing to close it but Respond and Let it go (OK when no card of theirs can answer), and can play no other card first. An answer ends it: one card a game each, no chains. **You choose after the card is through (owner 2026-12-18; state `choosing`, `POST …/card-plays/{id}/choose`).** The cards sheet only picks which card to play; nothing is chosen there. A card that asks for a choice (Steal, Copycat, Sabotage: one of their face-down heroes; Call the role: the role) asks once the other player has let it pass (or at once when they can't answer), in a bottom sheet of its own for that kind of choice, opened by itself on the match page and again from the page's main button ("Choose"); what it does then shows on the match page. Until you've chosen you can't lock in. A choice is checked when it's made (`GamePower.check`). After you play a card there's no OK button: what it did shows for a moment and goes. After a Peek the hand row swipes between your hand and theirs (two dots; it slides to theirs by itself). **Choosing a card** shows while their cards are open: opening and closing reach you at once; leaving the app or the page counts as closing; if their app just goes away it lapses after 20 seconds (renewed every 8, and you look again every 5 while it shows). **What a card did to your hand stays in sight (owner 2026-12-18).** Once the choice is made the result lands on whoever it was played on (the card again with its line and OK). A hero a card took stays in your hand row, greyed in a dashed box and marked "Gone" (one word for every card), with a small badge on the portrait's top right corner: a grabbing hand when it went to the other player (Steal), a ban sign when it was thrown away (Sabotage). A hero Copycat copied stays yours and pickable, with a copy badge in the same corner, so you know which one they hold too (`taken` and `copiedHeroIds` on your hand, from `card_effects` kinds `hero_taken` and `hero_copied`; only ever on your own hand). **A stopped card breaks (owner 2026-12-18: "a crack in the middle, and then the card is ripped"; a rule for every defence, not one card).** Wherever a card a defence stopped is shown, it stands whole for a moment, a crack runs down its middle, then it snaps into two torn halves that fall apart and go dim, and the light behind it goes out (`BrokenCard`, `CardStage broken`; still, in two, with reduced motion). That is any play that ends `blocked` (a guard that was up: Ward) or `cancelled` by an answer (Freeze, Mirror, any later one): whoever played it sees their own card break ("You played" with the guard's line, or "Rauf stopped it" and then Rauf's card lands), and whoever stopped it sees the other's card break ("Abdaal played" with the line and OK for a guard; "You stopped it" with what the answer did). Sabotage's text is just "Remove one hero from your opponent's hand." (owner 2026-12-18: the hero is simply gone, and they see which).
- **Winning:** the champion takes the title. If someone else held it, their hold ends (the title is stripped); if the champion was the defender, it counts as a defence. A player can hold many titles at once; every hold is kept (`title_holds`: since, until, defences), so a title has a lineage.
- **Lifecycle:** announced (players join) → live (entries locked, needs 2+ players) → finished (champion stored). **No entry deadline (user decision 2026-12-17):** entries stay open until the admin starts it (a Start button on the page and in the ⋮ menu); the join-by time, the auto-start and the last call are gone (V18 makes `join_by` optional; the every-minute job is deleted from JobRunr at start, `RetiredJobs`). **The next one by itself:** a day after a tournament ends (champion or cancelled), a job (`TournamentEngine.scheduleNext` → `TournamentService.announceNext`) announces the next, with everyone who played the last one in (they can leave); nothing happens if one is already open or newer. A holder dragged in to defend a returning title can't leave. **An overdue one is caught up at start (owner 2026-12-18: nobody should have to push one by hand):** the next tournament is a job set up when one ends, so one that ended before that existed, or whose job was lost, would never be followed; when the server starts it looks at every league once and announces an overdue tournament a minute later (`OverdueTournaments`, `TournamentEngine.overdue`). The admin can cancel an announced or live tournament; nobody wins the title. One tournament at a time per league that isn't finished or cancelled.
- **Formats (user decision 2026-12-14: each tournament can have its own, to keep it fun).** **Always a surprise (user decision 2026-12-17):** the server draws the format like the title, never the format of the tournament before it; the admin no longer picks. Every match is a **series** (first to N wins) between two players. **A role belongs to a match, not to a round (owner 2026-12-27: "in round 1 I could have a match of Fighter with person A while a match of Mage with person B"):** each series draws its own game 1 role when the tournament starts, with no role coming back until every active role has had a turn, so with three players a round's three matches are in three different roles and the next round uses the other three. Before that, every match of a round shared one role; tournaments drawn then keep theirs. **Every game is its own round (user decision 2026-12-17: so whoever got a bad hand or role gets a fresh chance):** in a best-of series each game has its own role and its own hands, made on the fly: game N+1's role is drawn (never one the series has had, `tournament_series_games`) and its hands dealt only once game N is saved; both players get "Game 2: Tank" and pick again on their own phones, blind. A game can't be fixed while a later game of the same series exists. Matches are played through Face-off as usual and count for the season; the tournament page shows the bracket.
  - **Round robin:** everyone plays everyone, 3 times with 3 players, twice with 4, once with 5+ (single games). Most wins takes the title; ties go to head-to-head among the tied players; if the top two are still level, a one-game **decider** settles it.
  - **Ties (user decision 2026-12-16: someone always earns it, never who joined first):** 1. wins; 2. wins against those on the same wins; 3. the kill difference in the matches between those still level; 4. the kill difference over the stage; 5. all kills scored; 6. who won the last match between them, which always separates two players, since everyone in a stage has met and a match has one winner. The app says which one it was ("Rauf over Arsalan: 1–1 against each other, kills 3–1"). A round robin whose top two are level after 2 still plays its decider.
  - **The Climb:** a qualifier round robin (twice with 3 players, once with 4+) sets the seeds (see Ties). Once the ladder has been played on, the seeds stay, even if a kill count is fixed later. Then the ladder, best of 3 each: the lowest of the top four (or top three) seeds plays the next one up, the winner climbs a rung, and the last rung is against seed 1, who starts that final 1–0 up. **The final is best of 5** (user decision 2026-12-17), so seed 1 needs two more wins and the climber three. With 2 players it's just a best-of-5 final.
  - **Double elimination (user decision 2026-12-17, the MLBB M5 World Championship's knockout scaled down):** a group stage, everyone plays everyone once (best of 1), sets the seeds. 3 seeds: upper semi seed 2 vs 3, upper final seed 1 vs the semi winner, lower final the semi loser vs the upper-final loser, grand final upper winner vs lower winner. 4 seeds (top four of 4+): two upper semis (1 v 4, 2 v 3), upper final, lower round 1 (the semi losers), lower final, grand final. Upper and lower series best of 3; the grand final best of 5, both at 0–0, no bracket reset. You're out after losing two series. 2 players: a best-of-5 grand final. Seeds stay once the knockout is played on.
  - **Lucky Lives (Rauf's format, settled by the owner 2026-12-30; V42).** Everyone is dealt their lives at the start by **three fair dice** (`tournament_entries.lives`; owner 2026-12-30, in place of an even 9 to 12: "pure random"). Each die has six faces: two skulls and a 3, all worth 3; a 4 and two pairs of swords, all worth 4. The three are added, so **9 to 12**, except that **three skulls is the dud, 7 lives, and three swords the lucky roll, 14** (`Bracket.livesOf`). Chances: 10 and 11 are 3 in 8 each, 9 and 12 about 1 in 11 each, the dud and the lucky roll 1 in 27 each (with one skull and one swords face per die it was 1 in 216, and the owner never saw one). Each round two players play **one game** and the others sit out, the seat going round (three players: a–b, a–c, b–c, a–b; with two left nobody sits out). **Every kill on you costs a life**; the game is always played to its end and lives are counted after it, never below zero, always from the recorded kills (so a fixed score is reflected, and the kill cards Discard and Sudden Death count as the round is recorded). No lives left and you are out; **the last player in takes the title**. Rounds are made one at a time, as each ends. If **nobody is out after 4 rounds, the most lives left wins**; level at the top, one **decider** game between the top two (level on lives: the more kills first). Two who run out in the same round play one game for **second place** before the champion is crowned. Cards that need a match of several rounds (Last Stand, Redo, Underdog, Shield, Decider, All In) are not playable in it, as in any single game. The owner chose 4 rounds over 6 knowing that with three players one sits out twice. In the app: the Lives tab is a tower (`LivesTower`), each card a player with their lives as pips and the number left. **The roll** (`LivesRoll`, `core/dice`; the owner chose every part of it on a preview page, 2026-12-30): when it starts, you learn your lives once on each device by throwing the dice yourself. Three small matte black dice, dusty and used, with bevelled edges, cut corners and their marks etched deep with neon lying in the cuts (numbers in the league blue, the skull ember red, the swords white with the amber spark; the owner: "the current colors is fire"), hang over a dark table, each standing on a corner and spinning about its own axis like a top, with its own lean, speed and way round (owner 2026-12-30). On each die the pairs sit opposite each other, like a real die's: skull opposite skull, swords opposite swords, the 3 opposite the 4. Tap: they are tossed with real physics, go dark the moment they are thrown (owner 2026-12-30: "when I start rolling, all of the colors are dead", so the result is the only colour there is; before, the neon stayed on low and flared at each knock), knock each other and the table (a puff of dust, a knock sound and a buzz each time), the last turn plays in slow motion, a low note marks half a second of waiting, then the dice light one by one, left to right, the sum building under them ("3 + 4 + 4"), and the total lands with sound, a ring, sparks and a shake: "11 LIVES". Three skulls come up dim and steady; three swords light every face and wash the screen white. Nothing stutters or flickers (he read that as a bug). What the skull and the swords are worth sits behind an info button at the top right (owner 2026-12-30, in place of a line at the foot: "the die area is clean"), and the stage's buttons have the app's own corners and their own pale colour, since the stage is dark in either theme. The server has already dealt the lives; the dice are told to show a throw that adds up to them. **It is drawn natively** (owner 2026-12-30: no web view and no browser tab in the app; native code and a new APK are fine): `engine.ts` is a three.js scene on the graphics chip through `expo-gl` (`GLView`, the same code on the web), `DiceStage` is the screen around it in ordinary app text, with `expo-audio` for the sounds and `expo-haptics` for the buzz. **Built the way a game builds its dice** (owner 2026-12-30, after the first build took over a second to open and stuttered: "opening the page shouldn't do anything at all", "smooth as butter", the design kept exactly). Measured on a fast computer, opening cost 1.2 s (the dozen sound players 0.54 s, the first frame 0.44 s) and every frame 6 ms of the app's thread; drawn in software it ran at 3 frames a second. So: (1) the throws are real but recorded: `tools/dice/throws.mjs` throws three dice with physics (cannon-es) and keeps 24 good throws in `throws.ts`; the app plays one back, sometimes mirrored, and paints the faces to suit the lives, so no physics runs on the phone; (2) every surface is one of six sheets of tiles (the four marks and the edge wear), not 22 pictures, at the same sharpness, and a die is one shape drawn once; (3) the table keeps its surface and so its look to the level, but its shadows come from one small picture of where the dice block the key light, in place of a shadow map every pixel read 36 times; it runs on and fades into the dark, so a tall screen no longer sees its far edge (the strip the owner saw); (4) the scene is drawn at two pixels a point and stretched; (5) the sounds are 7 players, made one at a time ahead of opening (`warmDice`, called by the roll and by the Version sheet), never while the dice open; (6) the dice live once, over the whole app (`DiceHost` in the root layout, `host.ts`), not in a window opened for each roll: `warmDice` builds the scene and draws it out of sight, a piece each frame so the app never stalls for long, and `showDice` only reveals it; they are let go 90 s after their last use. Because the stage is part of the app's own window, a pane that is a window of its own (the wide Settings pane) steps aside when the dice are shown from it. After: the dice are on screen 11 ms after the tap (from 1.2 s) and a frame takes 1.8 ms of the app's thread (from 6.2); drawn in software, 27 frames a second (from 3). The view is made only once the screen's size has settled (expo-gl never tells a scene its view grew). A phone has no canvas to draw on, so every surface and sound is baked once by `tools/dice` (`node bake.mjs`, a headless Chrome) into `apps/mobile/assets/dice`; on the phone the pictures are uploaded to the chip by hand (`pictures.ts`; expo-gl unpacks a picture on the app's own thread and cannot take compressed textures). There is no full-screen glow pass (it stalled a phone's processor): each mark has a soft halo sheet and each die a coloured lamp instead. A phone that can't hold 24 frames a second loses the table's reflections; one with no 3D at all is told the number plainly. `expo-gl`, `expo-audio` and `expo-asset` are native code, so this needs a new APK (PLAN.md 13). **Temporary:** Settings › Version has an admin-only row, Try the dice roll (three fair dice, nothing saved), so the owner can check the roll on a newly installed app before announcing it (owner 2026-12-30); to be taken out once it has been seen working on the phones. **Shrinker rule:** release builds are shrunk by R8, which strips the constructor of `expo-gl`'s view and renames a method its native code looks up by name, so the dice screen took the whole app view down in build 9 (a blank screen; found by the owner, 2026-12-30). `expo-build-properties` now adds `-keep class expo.modules.gl.** { *; }` (`android.extraProguardRules` in app.json); it changes the native build, so build 10 replaces build 9. A new native package is proven in a shrunk release build before it ships, not only in the debug build. Found in that proof and fixed with it: Android loads a picture file bottom-up, so every mark was drawn upside down there (pictures are now flipped on upload, as a browser does); and the wide Events page (tablets, big screens) never started the roll, only the tournament page did (Events now starts it in both layouts). **The table (owner 2026-12-31: the roll "has a reflection and the dice are a bit big"):** the dice stand on the same matte stone table as the Play tab's (core/dice/table.ts): the arena ring and the Arena swords engraved in it, no reflection, a soft pool of each die's colour under it, and the camera high and far back so the dice are small, in the hand and at the result.
  - Later formats (King of the Hill) plug into the same series engine. Swiss (M6/M7) needs far more than three players.
- **Finishing:** the series that decides it finishes the tournament by itself (the champion takes the title as above). The admin can still crown a champion by hand as an override, or cancel.
- **Fixing tournament matches:** a match in a series can't change its players or role. Its winner can change, or it can be deleted or undone, only while the tournament is live and no match that depends on it has been played (the ladder after the qualifier, later rungs, the decider). Hero and kill fixes are always fine.
- Permissions: guests read; players join or leave (their own entry, before it starts, in leagues they're a member of); the admin announces, starts, finishes and cancels (`@PreAuthorize`). Every write records an event (`tournament.*`).
- Core only (PLAN.md 1.1): tournaments, entries, titles and holds know no game. Hero hands and roles per round belong to the MLBB module and come with the format.

### 3.10 Push notifications (user decision 2026-12-14: OneSignal, free plan)
- **What sends one** (one heading, one short line, in the league's voice; a tap opens the tournament):
  - Announced (by the admin, or by Arena a day after one ended): everyone but the admin ("New title up for grabs: X", who defends it, "Join in.").
  - Live: its players. Cancelled: its players.
  - The next game of a best-of match: both its players ("Game 2: Tank", the score, "New hands are in: pick your hero.").
  - First pick in a match: the opponent ("Rauf has picked. Your turn."), or "Heroes are in" once both have. Never which hero; a changed pick says nothing.
  - A later match gets both players (a rung, the final, a decider): "You're up".
  - Champion: the champion ("♛ You took X"), the one they took it from ("Dethroned. Everyone saw it."), and everyone else.
  - A result in a tournament (user decision 2026-12-16): the rest of the league, not its two players ("♛ Rauf beat Arsalan", "Qualifier: 3 of 6 played.", and who plays next once that's settled). The match that crowns the champion has only the champion's pushes.
  - Title in danger: its holder, when someone else is one win from taking it (the final, a decider, or a round robin's last match), once per challenger.
- **Reminders (user decision 2026-12-16; core `reminders` package, checked every minute):**
  - **Evening, 8 PM:** what's waiting on you in the live tournament: matches ready to play, and ones that need your hero. Nothing waiting on you (or only on the other player), or a tournament that went live in the last 3 hours: nothing.
  - **Your pick:** your opponent picked 3 hours ago and you haven't. Once per match; several at once share one message.
  - **Quiet league:** no match for 3 days ("Nobody has played since Friday"), at 8 PM, once per quiet spell, to whoever got nothing else that evening.
  - **Sunday recap, 6 PM:** most wins in the last 7 days, the best streak (3 or more), who never played. A week without a match has none. Imported and seeded matches don't count.
  - **Limits:** never between 11 PM and 10 AM, at most two reminders a day per person, and never within two hours of the last one. A reminder missed while the server was down still goes out up to two hours late. No push for every normal match: people would mute the app.
  - The time zone is `REMINDERS_ZONE` in the server .env (default Asia/Riyadh). `reminders` (V13) has one row per reminder sent, which is what keeps each to once. Who has picked comes through `GameModule.readyForSeries` (when, never which hero), so the core knows nothing about heroes.
- **App first, never twice (user decision 2026-12-14):** each phone or browser has its own switch. The Android app reports whether its push is on (`PUT /v1/me/push/app`, at every start and when the switch changes; `users.push_app_at`, V11). While that's within 30 days, the user's pushes go to the Android app only (`isAndroid`), not to browsers they once switched on; otherwise to every device they switched on. A browser's Settings switch says "You get these in the Android app." (`GET /v1/me/push`). Only a change between on and off is recorded as an event.
- **New Android apps announce themselves (user decision 2026-12-14):** `app_releases` (V12) records each APK by its runtime version (the fingerprint of the native code; build 6 is the starting point). The admin installs a new APK, then Settings › Version shows **Announce this app to everyone** (`POST /v1/admin/app/android`): it becomes current and every Android app gets "New Arena app" (`isAndroid`). Older apps ask `GET /v1/app/android?runtime=` and show a one-line banner under the header with **Install** (the download link). An app not on record (one being tried before the announcement) never sees the banner.
- **Who:** users with a login only; a player without one has no app to get it. A user's OneSignal external id is `arena-<user id>` (OneSignal rejects "1" and other bare placeholder ids, found 2026-12-14 when the first user's pushes never arrived); the apps log in with it on sign-in and out on sign-out, and the server sends to it.
- **How:** core `notifications` package. `Notifier` queues a message inside the write; it goes out only after the commit, as a background job (`PushDispatcher`, `PushJob`, section 3.11), through OneSignal's REST API (`POST https://api.onesignal.com/notifications`, `include_aliases.external_id`, `target_channel: push`, `data.path`, `web_url`). App ID and REST API key come from the server .env (`ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY`); empty = push off. The key is never logged or shipped in the app. OneSignal answers 200 even when nobody could get the push (an empty `id`, with `errors`): the server logs that as a warning, and also names the users it could not reach when only some could.
- **Apps:** Android uses `react-native-onesignal` + `onesignal-expo-plugin` (native code: **a new APK** is needed, and with the fingerprint runtime the over-the-air updates for it only reach that new APK). The web app (iPhones) uses the OneSignal Web SDK v16 with `/OneSignalSDKWorker.js` at the site root; iPhones only get web push from the Home Screen app (iOS 16.4+). The public App ID sits in `app.json` `extra.oneSignalAppId`. Android notifications use Arena's own icons (`onesignal-expo-plugin` `smallIcons`: the white swords and star from the monochrome icon, 96×96; `largeIcons`: the app icon, 256×256; from APK build 6). Settings has one switch, Push notifications (turning it on asks the phone or browser); Android also asks once after sign-in.

### 3.11 Background jobs (user decision 2026-12-16: a real job runner)
- **JobRunr** (the Hangfire of Java, `jobrunr-spring-boot-4-starter`) runs inside the API and keeps its jobs in our Postgres (`jobrunr_*` tables, created by JobRunr itself, not Flyway). Its usage statistics are off.
- **Recurring:** `reminders`, `tournament-entries` and `season-ends` every minute (they look at what's due, so a changed pick or date needs no rescheduling; no retry, the next minute looks again), `hero-refresh` every Monday at 04:00 UTC (5 retries; there is no sync button, user decision 2026-12-16).
- **One-off:** every push. OneSignal unreachable, busy (429) or broken (5xx) is tried again up to 5 times over a few minutes, always with the same idempotency key, so it can't arrive twice. Any other refusal is only logged.
- **Dashboard:** port 8000, off unless `JOBS_DASHBOARD=true`, with a password (`JOBS_DASHBOARD_PASSWORD`). Published on the VPS's loopback only; reach it through an SSH tunnel.
- The SSE heartbeat stays a plain in-memory timer: it's about open connections, not work to keep.

---

## 4. Architecture

```
┌──────────────────────────┐   HTTPS + JSON (Bearer JWT)   ┌───────────────────────────────┐
│ Expo app (iOS / Android) │ ────────────────────────────▶ │ Reverse proxy on the VPS      │
│ React Query + MMKV cache │ ◀── SSE /events (live) ────── │ arena.abdaalrana.com (TLS)    │
│ generated API client     │                               └──────────────┬────────────────┘
│ secure-store: refresh tk │                                              │ :8081
└──────────────────────────┘                               ┌──────────────▼────────────────┐
                                                           │ arena-api (Spring Boot, J21)  │
                                                           │ Security/JWT · Flyway · SSE   │
                                                           │ connectors/mlbb               │
                                                           │ /data/uploads (portrait cache)│
                                                           └──────────────┬────────────────┘
                                                                          │ docker network
                                                           ┌──────────────▼────────────────┐
                                                           │ portfolio_db (Postgres 17.9)  │
                                                           │ database: arena  user: arena  │
                                                           └───────────────────────────────┘
```

### 4.1 Repository layout
```
arena/
  api/                         Spring Boot (Maven wrapper, Java 21)
    pom.xml
    Dockerfile                 build context = repo root (needs games/ and seed/)
    src/main/java/com/abdaalrana/arena/
      auth/ users/ accounts/ leagues/ events/ common/    the core (never imports a game module)
      games/                   game definitions (games/*.json), GameModule interface + registry
      games/mlbb/              MLBB module: heroes/ roles/ matches/ (incl. CSV export) seed/, MlbbModule, bootstrap
      connector/               GameConnector, registry, crypto, cache (milestone 11)
      connector/mlbb/          the MLBB connector (section 11)
    src/main/resources/db/migration/   Flyway V1__init.sql, ...
    src/test/java/...          JUnit 5 + Testcontainers
  apps/
    mobile/                    Expo app (Expo Router, TypeScript)
  packages/
    shared/                    TypeScript: stats functions + tests, generated API client, formatters
  games/
    mlbb.json                  game definition (section 1.1)
  seed/mlbb/
    heroes.csv                 Appendix B
    matches.csv                Appendix A
  infra/
    docker-compose.yml         the arena-api service for the VPS
    proxy/                     nginx and caddy snippets for arena.abdaalrana.com
    .env.example
  .github/workflows/
    deploy-api.yml             on push to main when api/**, games/**, seed/** change
    rollback-api.yml
    ci.yml                     PRs: mvn verify, pnpm test, typecheck, lint
  package.json, pnpm-workspace.yaml    (apps/mobile, packages/shared)
  PLAN.md                      this file
  PLAN-v1-original.md          the original brief, for history
```

- **Stats maths lives in `packages/shared`** as pure TypeScript functions with unit tests against section 3.8. The server returns raw data; the app computes stats. The server doesn't duplicate the maths unless a summary endpoint is needed later.
- **API contract:** springdoc serves `/v3/api-docs` (off in prod). The API test suite writes it to `packages/shared/openapi.json` (keys sorted, stable), and `pnpm --filter @arena/shared gen:api` turns that into `packages/shared/src/api/schema.ts`; `createArenaClient` wraps it with `openapi-fetch`. Every DTO property is **required unless annotated `@ApiNullable`**, so the TypeScript types say exactly what can be null. CI fails if either generated file is stale, so the app can't drift from the API. The shared package uses TypeScript 6 (TypeScript 7 has no compiler API, which the generator needs).

### 4.2 Client stack
- Expo SDK (latest stable), Expo Router (file-based tabs), TypeScript strict.
- `@tanstack/react-query` for server data, persisted with `react-native-mmkv`. The app opens with the last synced data instantly, then refetches.
- Generated API client from `packages/shared` (OpenAPI types + a small fetch wrapper that adds the access token and refreshes it on 401).
- `react-native-reanimated` + `react-native-gesture-handler` for the wheel, bars and sheets.
- `react-native-svg` for charts and icons, or `@shopify/react-native-skia` if wheel performance needs it (start with SVG + Reanimated).
- **`@gorhom/bottom-sheet`** for the hero picker, edit match, Fill from game, and the "Sign in to save" prompt.
- **Back closes what is open before it changes the page** (owner report 2026-12-30: with a player's sheet open on Stats, Android's Back left the sheet up and went back a tab behind it). A Gorhom sheet is not a window of its own, so nothing told it about Back. Now every sheet and the side panel say so while they are open (`src/ui/back.ts`: `useSheetBack` in `Sheet` and in the three sheets that use Gorhom directly, `useBackCloses` in `SidePanel`), and Back closes the top-most one only: a sheet opened from a sheet first, a sheet opened inside the side panel before the panel. Android: the back key and the back gesture, taken before the router. Browsers: while anything is open one extra history entry stands on the page's own, so Back steps off it and the page stays; closing any other way takes that entry away again, and the router's own history writes are put where it meant them while the entry is there. A new sheet built on Gorhom directly must spread `useSheetBack` too. Other full-screen pop-ups (a card's viewer, the season menu) are windows of their own: Android's Back already closes them; a browser's Back does not yet.
- `expo-secure-store` for the refresh token. The access token stays in memory only.
- `expo-image` for hero portraits (caching, sends the auth header, falls back to initials). No image picker: there are no uploads.
- `lucide-react-native` (+ `react-native-svg`) for every icon; Pulp Display through `expo-font` (was Schibsted Grotesk until 2026-12-12).
- `expo-haptics`: a light tick as the wheel slows, a success haptic on save.
- Fonts with `expo-font`: Inter (400/500/600/700) and Barlow Condensed (600/700).
- An SSE client for React Native (choose at milestone 3, e.g. `react-native-sse`), or `fetch` streaming.
- Check current versions of each package (Context7 or the package docs) when adding it. Don't rely on versions remembered from training.

### 4.3 Server stack
- Spring Boot 4.2.x on Java 21 (moved from 3.5 before milestone 2, because 3.5's open-source support has ended). Portfolio-Core-Api stays on 3.5, so Boot 4 differences apply: modular starters, Jackson 3 by default, test slices in their own `*-test` starters and packages (e.g. `org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc`). Check the Boot 4 docs rather than copying portfolio code verbatim. `spring.threads.virtual.enabled=true`.
- Starters: webmvc, data-jpa, validation, security, actuator (health only, not public), cache (Caffeine). Tests: `spring-boot-starter-webmvc-test` (plus the matching `*-test` starter for each module that has one, e.g. security).
- Flyway (`flyway-core` + `flyway-database-postgresql`), with `ddl-auto=validate`.
- springdoc-openapi (webmvc). Swagger UI is enabled in local dev only.
- JWT: Spring Security's OAuth2 resource server (Nimbus) with an HS256 key from `JWT_SECRET` (base64, ≥ 32 bytes; the app refuses to start without it). No extra JWT library. Every request reloads the user from the database (`AccountGateFilter`), so disabling, demoting or resetting an account takes effect immediately, not when the 15-minute token expires.
- Passwords: Spring Security `Argon2PasswordEncoder` (argon2id; needs BouncyCastle). Check the current factory method in the docs when implementing.
- Rate limiting: a small in-memory sliding-window limiter (`common/RateLimiter`, Caffeine-backed so keys expire). One API instance, so no shared store is needed. Client IPs come from the proxy's `X-Forwarded-For` (`server.forward-headers-strategy: native`, trusted for local/private addresses only).
- Images: there are no user uploads (decided 2026-12-11). Thumbnailator (+ TwelveMonkeys for WebP) re-encodes the official portraits the connector downloads; they are served only through the signed-in `/portraits/:id`. The milestone 4 upload endpoints and `/uploads` static serving are removed with the V2 cleanup.
- Encryption of connector sessions: `javax.crypto` AES-256-GCM (section 11).
- Outbound HTTP for the connector: Spring `RestClient` on the JDK `HttpClient`.
- DTOs are Java **records** with Bean Validation annotations. Lombok is allowed on JPA entities only.
- Time: `TZ=UTC`, `-Duser.timezone=UTC`, `spring.jpa.properties.hibernate.jdbc.time_zone=UTC`. Every column is `timestamptz`; Java uses `Instant` / `OffsetDateTime`, never `LocalDateTime`.
- Errors: one `@RestControllerAdvice` returning `{ "error": { "code": "...", "message": "...", "fields"?: {...} } }`. No stack traces, SQL or internal ids in messages.
- Follow the team's secure-coding standard (ISO 27001 A.8.28 / OWASP ASVS) where it applies to Java: parameterised queries only (JPA / named params), secrets from env only, redacted logging, least-privilege DB user.

### 4.4 Environment variables (API)

| Name | Purpose |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` (add `seed` once, section 6.3) |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://portfolio_db:5432/arena` |
| `SPRING_DATASOURCE_USERNAME` / `_PASSWORD` | the `arena` DB user |
| `JWT_SECRET` | ≥ 32 random bytes, base64 |
| `CONNECTOR_TOKEN_KEY` | 32 random bytes, base64 (AES-256-GCM key for game sessions) |
| `PUBLIC_URL` | `https://arena.abdaalrana.com/api` (not read by any code yet) |
| `UPLOAD_DIR` | `/data/uploads` (Docker volume; the connector's portrait cache) |
| `ADMIN_BOOTSTRAP_USERNAME` / `_PASSWORD` / `_PERSON` | first start only (section 3.1) |
| `CONNECTOR_MLBB` | `on` / `off` |
| `MLBB_AUTH_BASE`, `MLBB_DATA_BASE`, `MLBB_STATS_BASE`, `MLBB_ACADEMY_BASE`, route names | captured in section 11, step 1. Never committed |

---

## 5. Database schema (PostgreSQL 17, Flyway `V1__init.sql`)

```sql

create table games (
  id          text primary key,                 -- 'mlbb'
  name        text not null,
  active      boolean not null default true
);

create table users (                             -- players; the login is optional
  id                   bigserial primary key,
  name                 text not null unique,     -- display name, e.g. 'Rauf'
  username             text unique check (username = lower(username)),  -- null = no login
  password_hash        text,                     -- argon2id; null = no login
  role                 text not null default 'PLAYER' check (role in ('ADMIN','PLAYER')),
  must_change_password boolean not null default true,
  disabled_at          timestamptz,
  created_at           timestamptz not null default now(),
  last_login_at        timestamptz,
  check ((username is null) = (password_hash is null)),
  check (role = 'PLAYER' or username is not null)  -- an admin always has a login
);

create table refresh_tokens (                    -- one row per issued refresh token; rotated on use
  id           bigserial primary key,
  user_id      bigint not null references users(id),
  family_id    uuid not null,                    -- one family per sign-in on a device
  token_hash   bytea not null unique,            -- SHA-256 of the opaque token; the token itself is never stored
  device_name  text,                             -- e.g. "Pixel 8", shown in Admin › Users › Sessions
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,             -- created_at + 90 days, sliding on rotation
  used_at      timestamptz,                      -- set when rotated; reuse of a used token revokes the family
  revoked_at   timestamptz
);
create index on refresh_tokens (user_id) where revoked_at is null;

create table game_accounts (                     -- a user's linked account in one game (one per game)
  id                  bigserial primary key,
  user_id             bigint not null references users(id),
  game_id             text   not null references games(id),
  external_id         text   not null,           -- MLBB: "roleId:zoneId"
  display_name        text, rank text, avatar_url text,
  session_enc         bytea,                     -- AES-256-GCM: 12-byte IV || ciphertext || tag. Never sent to the app
  session_expires_at  timestamptz,
  status              text not null default 'linked' check (status in ('linked','needs_relink','unlinked')),
  linked_at           timestamptz not null default now(),
  last_used_at        timestamptz,
  unique (user_id, game_id),                    -- one account per game per user
  unique (game_id, external_id)
);

create table leagues (
  id          bigserial primary key,
  game_id     text not null references games(id),
  name        text not null,                     -- 'Seven Sins'
  created_at  timestamptz not null default now(),
  unique (game_id, name)
);

create table league_members (                    -- who plays in a league, and in what order
  league_id   bigint not null references leagues(id),
  user_id     bigint not null references users(id),
  sort_order  int    not null default 0,         -- list order; also chart series order
  active      boolean not null default true,
  primary key (league_id, user_id)
);

create table roles (                             -- per league, used by the wheel
  id          bigserial primary key,
  league_id   bigint not null references leagues(id),
  name        text   not null,
  sort_order  int    not null default 0,
  active      boolean not null default true,
  color       text,                              -- null = game default or fallback palette
  icon        text,                              -- sword | shield | dagger | wand | target | heart | null
  unique (league_id, name)
);

create table characters (                        -- heroes for MLBB; per game
  id                 bigserial primary key,
  game_id            text not null references games(id),
  name               text not null,
  primary_role       text not null,              -- the character's own role (free text)
  external_id        text,                       -- MLBB hero id
  image_path         text,                       -- unused (no uploads); dropped in V2
  remote_image_url   text,                       -- source URL from the connector sync
  cached_image_path  text,                       -- our server copy of the official portrait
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
  league_id          bigint not null references leagues(id),   -- denormalised for per-league uniqueness
  season_id          bigint not null references seasons(id),
  match_no           int    not null,                          -- 1..n within season
  role               text,                                     -- round role (nullable for imports)
  player1_id         bigint not null references users(id),
  character1_id      bigint references characters(id),
  player2_id         bigint not null references users(id),
  character2_id      bigint references characters(id),
  winner_id          bigint not null references users(id),
  score1             int not null default 0 check (score1 >= 0),  -- MLBB: kills
  score2             int not null default 0 check (score2 >= 0),
  external_ref       text,                                     -- MLBB: BattleID
  source             text not null default 'manual' check (source in ('manual','import','seed','fill_from_game')),
  note               text,
  idempotency_key    uuid unique,                              -- from the Idempotency-Key header
  created_by_user_id bigint references users(id),              -- null for seed rows
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,                              -- admin delete from History (soft)
  check (player1_id <> player2_id),
  check (winner_id in (player1_id, player2_id)),
  unique (season_id, match_no)
);
create index on matches (season_id) where deleted_at is null;
create unique index matches_external_ref_per_league
  on matches (league_id, external_ref) where external_ref is not null and deleted_at is null;

create table connector_cache (
  key         text primary key,                  -- 'mlbb:match:495691682190375505'
  body        jsonb not null,
  fetched_at  timestamptz not null default now(),
  ttl_seconds int                                -- null = keep forever
);

create table connector_debug (                   -- raw upstream JSON, kept 7 days, admin-only
  id          bigserial primary key,
  connector   text not null,
  call        text not null,
  body        jsonb not null,
  created_at  timestamptz not null default now()
);

create table events_log (                        -- audit trail; also feeds SSE
  id          bigserial primary key,
  league_id   bigint references leagues(id),     -- null for global events
  actor_user_id bigint references users(id),
  kind        text not null,                     -- match.created|updated|deleted|undone, lists.updated, season.closed, media.updated, account.linked|unlinked, user.created|reset|disabled
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
```

### 5.1 Notes
- "Player" in the UI = `users` (+ `league_members` per league); "login" = the optional username/password on a user; "hero" = `characters`; "kills" = `score1/score2`.
- **Flyway `V2` (shipped in 4b, applied on the VPS 2026-12-11):** V1 had separate `people` and `users`. V2 moves `people.name` into `users`, turns every login-less person into a user without a login, repoints `game_accounts`, `league_members` and `matches` to `users`, renames `person1_id/person2_id` to `player1_id/player2_id`, and drops `people`, `people.photo_path` and `characters.image_path` (no uploads). It kept every match and the seeded Seven Sins data (verified by `MigrationV2Test` and a dry run on a copy of the VPS data). It also moves the default wheel roles to the Scorecard colours and lucide icons.
- The `arena` DB user owns only the `arena` database and has no rights on the portfolio's tables.
- A nightly job deletes `connector_debug` rows older than 7 days, expired `refresh_tokens` older than 30 days, and expired `connector_cache` rows.

### 5.2 Match numbering (must be one transaction)
```sql
select id from seasons where id = :seasonId and is_current for update;  -- serialises saves per season
select coalesce(max(match_no), 0) + 1 from matches where season_id = :seasonId;  -- includes soft-deleted rows
insert into matches (...) values (...);
```
- Postgres rejects `FOR UPDATE` together with an aggregate. Locking the season row is the fix, and it also blocks a save racing a season close.
- Soft-deleted rows still count in `max`, so an admin delete leaves a gap. Undo hard-deletes, so its number is freed (section 3.5).
- **Undo is only allowed while the match is still the season's highest number.** Otherwise the API returns `409 UNDO_TOO_LATE` and the admin must delete it from History instead. This keeps numbers unique without renumbering.

### 5.3 Idempotency
`POST /matches` requires an `Idempotency-Key` (UUID). If a match with that key exists, the API returns it with `200` instead of inserting again. The offline queue reuses the same key on every retry.

---

## 6. API

Base URL `https://arena.abdaalrana.com/api/v1`. JSON everywhere. **Core** routes sit directly under `/v1`; each **game module** has its own prefix, `/v1/<gameId>/...` (MLBB: `/v1/mlbb/...`). Paths below are written without `/v1`. Errors: `{ "error": { "code": "FORBIDDEN", "message": "..." } }`. Auth column: **G** public, **P** signed in, **A** admin.

### 6.1 Auth
| Method & path | Auth | Body → result |
|---|---|---|
| `POST /auth/login` | G | `{ username, password, deviceName }` → `{ accessToken, refreshToken, user }`. Access token: JWT, 15 min, claims `sub`, `role`. Refresh token: 256-bit random, opaque |
| `POST /auth/refresh` | G | `{ refreshToken }` → a new pair. The old token is marked used. **Reusing a used token revokes the whole family** (likely theft) |
| `POST /auth/logout` | P | `{ refreshToken }` → revokes that family |
| `PUT /auth/password` | P | `{ currentPassword, newPassword }`. Min 10 chars, not equal to the username. Clears `must_change_password`, ends **every** sign-in and returns a fresh token pair (same shape as login) |
| `GET /me` | P | `{ id, name, username, role, mustChangePassword }` |

- While `must_change_password` is true, every endpoint except `/auth/*`, `GET /me` and the public reads returns `403 PASSWORD_CHANGE_REQUIRED`.
- Login answers `401 BAD_CREDENTIALS` for both an unknown user and a wrong password, in similar time (always run the hash check).
- Rate limits: login 5 failures per username per 15 min and 20 per IP per 15 min (`429`); writes 60/min per user.

### 6.2 Read (all **G** unless marked)

**Core** (every game):
| Method & path | Returns |
|---|---|
| `GET /games` | Supported games: definition, whether the connector is on, `charactersSyncedAt` |
| `GET /leagues` | All leagues with their game |
| `GET /leagues/:id` | The core view: `{ league, game, season, seasons, members, version }` |
| `GET /leagues/:id/seasons` | All seasons, newest first |
| `GET /players` | Players (id, name, `hasLogin`) with linked game-account profile fields (in-game name, rank, avatar). Never usernames, sessions or tokens |
| `GET /leagues/:id/events` | SSE stream for the league. Each event: `{ id, kind, payload, version }`. Supports `Last-Event-ID`. Comment heartbeat every 25 s. Sends `X-Accel-Buffering: no`. Kinds: `match.created` / `match.updated` (payload: the match), `match.deleted` / `match.undone` (`{ id, matchNo, seasonId }`), `lists.updated` (`{ list: "members" \| "roles" }`), `season.closed`, and the global `league.created`, `characters.updated`, which reach every league's listeners. A match being played: `match.started` and `match.live` (payload: the live match itself, with its count, winner mark and `version`), `match.stopped` (`{ id, startedById, saved }`: saved, left by everyone, or replaced). A reconnect can repeat one event: dedupe by `id`. **The stream is public: no payload ever carries anything private** (a hand, who holds a card, a hero before both are in) |

**MLBB module** (`/mlbb/...`; a non-MLBB league answers 404):
| Method & path | Returns |
|---|---|
| `GET /mlbb/leagues/:id/bootstrap` | Everything the MLBB screens need: `{ core: <the core view>, roles, heroes, matches (current season) }`. `?since=<version>` → `304` when nothing changed |
| `GET /mlbb/leagues/:id/seasons/:seasonId/matches` | Matches of a season (season picker in Stats and History) |
| `GET /mlbb/leagues/:id/export/seasons/:seasonId.csv` | CSV of a season, in the seed format plus `created_at` |
| `GET /mlbb/portraits/:heroId` | **P.** The cached official portrait. `404` if none is cached. Never served to guests (milestone 11) |
| `GET /mlbb/guide` | **P.** The guide (8.9): every hero's skills as synced with Moonton's specialities and durability, the catalogue of items, emblems and talents, its pairs, and its answers (which item answers which fact about an enemy). Each hero carries `relations` (STRONG and WEAK: the game's sentence and our hero ids). Each item and talent carries `game` (the game's own stat lines and text, matched by name) once fetched, and `spells` lists the battle spells in the game's words. `ETag` and five minutes of private cache. |
| `GET /mlbb/guide/skill-icons/:heroId/:slot`, `GET /mlbb/guide/icons/:key` | **P.** A skill's, item's or talent's picture. `404` if none is stored |

`version` = the max `events_log.id`.

### 6.3 Write

**Core:**
| Method & path | Auth | Body / notes |
|---|---|---|
| `PUT /leagues/:id/members` | A | `[{ userId?, name, sortOrder, active }]`. Replaces the league's player list (new names create players without a login; missing ones → `active=false`) |
| `POST /leagues` | A | `{ gameId, name }` → the league with "Season 1"; the game's module adds its own setup (MLBB: the default wheel roles). `400 GAME_NOT_PLAYABLE` for a game without a module |
| `PUT /leagues/:id/seasons/current/end` | A | `{ endsAt }`, from tomorrow up to a year ahead (`400 BAD_SEASON_END`). Seasons close by themselves; there is no close endpoint |

**MLBB module:**
| Method & path | Auth | Body / notes |
|---|---|---|
| `POST /mlbb/leagues/:id/matches` | P (member) / A | `{ role, player1Id, character1Id, player2Id, character2Id, winnerId, score1, score2, externalRef? }` + header `Idempotency-Key`. Current season only. Returns the match with `matchNo` |
| `GET /mlbb/leagues/:id/matches/live` | public | The matches being played, each `{ id, role, player1Id, character1Id, player2Id, character2Id, seriesId?, startedById, startedAt, kills1, kills2, winnerId?, version }`. Read when a screen opens; the stream carries every change after that (the bootstrap keeps its `live` for older apps) |
| `PUT /mlbb/leagues/:id/matches/live` | P (member) / A | Start: `{ role, player1Id, character1Id, player2Id, character2Id, seriesId?, kills1?, kills2?, winnerId? }`, same checks as saving. A tournament match: its two players or the admin only (`NOT_YOUR_MATCH`). **201** a new match (on the score the phone brings, if it kept count with no signal), `match.started`, and `match.stopped` for any match it replaced; **200** these two already had it up: the caller is on it, its score stays, its heroes follow the caller's (`match.live` if they changed) |
| `PUT /mlbb/leagues/:id/matches/live/:liveId/here` | as Start | This phone has the match open to score it: it stays up while anyone scoring it does. Changes nothing anyone sees, no event |
| `POST /mlbb/leagues/:id/matches/live/:liveId/kills` | as Start | `{ playerId, delta: 1 \| -1 }`: one kill more or less, as a step (two phones counting both count), never under 0 or over the game's most; `match.live`. `409 MATCH_NOT_LIVE` once it's saved or gone |
| `PUT /mlbb/leagues/:id/matches/live/:liveId/winner` | as Start | `{ winnerId? }`: marks the winner (one of the two) or takes the mark off; `match.live`. Saved only by saving the match |
| `DELETE /mlbb/leagues/:id/matches/live` | P (member) / A | Left without saving: this person is off the match; it comes down when the last one scoring it has left; `match.stopped` |
| `DELETE /mlbb/leagues/:id/matches/:matchId/undo` | P or A, creator only, ≤ 10 s | Hard delete. `409 UNDO_TOO_LATE` past 10 s or if a later match exists |
| `PATCH /mlbb/leagues/:id/matches/:matchId` | A | Any match field (fix mistakes from History) |
| `DELETE /mlbb/leagues/:id/matches/:matchId` | A | Soft delete |
| `PUT /mlbb/leagues/:id/roles` | A | `[{ id?, name, sortOrder, active, color?, icon? }]`. Replaces the wheel roles; missing → inactive; a rename carries to past matches |
| `GET /mlbb/portraits/:id/print` | P | The portrait as ink for the posters: `{ size: 74, ink: base64 }`, one byte a point. Signed-in only, like the portrait |
| `POST /mlbb/heroes`, `PATCH /mlbb/heroes/:id` | A | `{ name, primaryRole }` / `{ name?, primaryRole?, active? }`: add or fix one by hand |

### 6.4 Admin (global, **A**)
| Method & path | Does |
|---|---|
| `GET /admin/users` | Every player with role, whether they have a login, status, last sign-in, active sessions |
| `POST /admin/users/:id/login` | `{ username, role }` → `{ user, temporaryPassword }` (shown once). Gives an existing player a login. New players without a login come from `PUT /members` |
| `PATCH /admin/users/:id` | `{ name?, role?, disabled? }`. Can't remove the last enabled admin |
| `POST /admin/users/:id/reset-password` | → `{ temporaryPassword }`, revokes all sessions |
| `DELETE /admin/users/:id/sessions` | Revokes all refresh-token families (sign out everywhere) |

### 6.5 Seeding and import (profile `seed`)
Run once on the VPS: `docker compose run --rm arena-api --spring.profiles.active=prod,seed`. Locally: `./mvnw spring-boot:run -Dspring-boot.run.profiles=local,seed`.

The seed runner is **idempotent**: it skips any step whose data already exists. It:
1. Creates game `mlbb` from `games/mlbb.json`.
2. Imports `seed/mlbb/heroes.csv` as characters.
3. Creates players Abdaal, Rauf, Arsalan (without logins; Abdaal's comes from the bootstrap admin).
4. Creates league "Seven Sins" with those three as members in that order, plus the default MLBB roles and "Season 1" as current.
5. Imports `seed/mlbb/matches.csv` with `match_no` from the file and `source = 'seed'`. The optional `battle_id` column becomes `external_ref` (filled for matches 44–46, Appendix A).

Import maps names to ids. A hero or player name that isn't found **fails the whole seed** (one transaction) with the row number.

The admin account is created by the bootstrap rule (section 3.1), not by the seed, so the seed can run before or after first start. Accounts for Rauf and Arsalan are created afterwards by the admin in the app.

---

## 7. Auth on the phone
- **Signed out (guest), redone 2026-12-18 (owner: "a visual of the app, not every feature"):** Play (Spin), Events (the tournament, its page, the Hall of Fame) and the Stats standings. History, rivalries, the record book, players' seasons and cards are for signed-in players: where they'd be, one line and Sign in (`core/shell/GuestNote`). Before: every tab worked read-only and Spin works. Settings opens with a Sign in card for guests (decision 2026-12-12). Tapping "Face-off" opens a bottom sheet "Sign in to record matches" with the sign-in form inline; Settings ends with a "Sign in" row.
- **Sign-in screen:** the Arena mark, username, password (with an `eye` icon button to show it), "Sign in". An `x` icon closes it back to guest mode. No sign-up link; the copy says "Ask the admin for an account."
- **First sign-in:** goes straight to "Choose a new password" and can't be skipped.
- **Invite link (2026-12-11, user decision):** after "Let them sign in" or "Reset password", the sheet shows the temporary password ("shown once") and a **Share invite** button: the phone's share sheet (the browser's where there is one, else the message is copied) with a short welcome, the league name, the link `https://arena.abdaalrana.com/welcome#u=<username>&p=<temporary password>`, and the username and password as text. `/welcome` signs in with them and lands on "Choose a new password" with the temporary password already filled in (hidden), "Welcome, Rauf!". The username and password ride in the URL fragment, which browsers never send to a server (so not in Nginx or Cloudflare logs); the page wipes it from the address bar at once, and the password stops working once they pick their own. Android: invite links open the installed app (App Link, verified by assetlinks.json); without the app they open the web app.
- **Tokens:** the refresh token is kept in `expo-secure-store`; the access token in memory. On launch, the app refreshes silently. On a 401 it refreshes once and retries; if that fails, it drops to guest mode with a toast "Signed out. Sign in again."
- **Sign out:** the last row of Settings (signed-in name, "Change password", `log-out` icon button). It calls `/auth/logout`, clears secure storage and keeps the cached read data.
- A queued offline save needs a valid session to sync. If the user was signed out meanwhile, the queue waits and History shows "Sign in to sync 1 match."
- **There is no user profile** (decided 2026-12-11): no profile screen, no own-photo upload, no avatar in the header.
- **Names (decided 2026-12-12):** the username is only for signing in and is never shown publicly (guests see names only). The **name** is what everyone sees, and each player can change their own in Settings ("Your name", `PUT /v1/me/name`); the admin can rename anyone (Players › ⋯ › Rename, `PATCH /v1/admin/users/:id`). Rules in one place (`PlayerNames`): 1-40 letters, digits, spaces and .'_-, trimmed (inner spaces collapsed), unique ignoring case. A rename records `lists.updated` (members) in each of the player's leagues so open apps refresh. Guests keep browsing (no pseudonyms, user decision).

---

## 8. Screens and behaviour

Approved design: the **"Scorecard"** canvas, https://claude.ai/artifact/XuB2TkZFY7A5LwWAgQZTM7 (11 frames, including a Decisions frame with the reasoning behind each choice). When this section and the canvas disagree, ask.

**Principles:** minimal (one primary action per screen, more empty space, no decorative chips, badges, glows or step indicators); grouping by layered surfaces and hairlines, never shadows; **every secondary action is an icon-only button** (44px hit area, accessibility label); text buttons only for primary actions: Spin, Face-off, Save match, Sign in, Done, plus a few in-card actions (Link, Save changes, Close season).

**Navigation:** bottom tabs Play, Stats, History, Settings with lucide icons `dices`, `trophy`, `history`, `settings`. The active tab is `text` colour, inactive `textMuted`; a soft spring on change. The header is slim: the Arena mark and the league name (tap to switch league when there is more than one). **No sync dot and no account button in the header.** Settings (user decision 2026-12-12) opens with a profile card (12 px corners, light border: initials avatar, name, role, chevron; a guest sees "Sign in") that opens the profile sheet (redone 2026-12-12, user: "bigger, give it some life"): no header row; on top a 112 px hero face with a pencil (tap to pick any hero) over a soft glow in that hero's role colour, the name large (♛ for the leader), "Admin · Seven Sins", a line saying which face is in use ("Use auto" to reset), and this season at a glance (place, record, win %, current streak with an amber flame from 2). Then Account: Your name edited in place (saves on done or tapping away, a green tick when saved, the error under it; no sheet) and Change password; Appearance as two switches (user decision 2026-12-12): Match my phone (System) and Dark mode (greyed while matching, showing what the phone is using; turning matching off keeps the current look); no sign-out in the sheet. A guest's card says "Guest, Not signed in" and its sheet shows a large person icon, "Welcome to Arena" and Appearance. **Sign out (or Sign in for a guest) is the last button on the Settings page** (user decision 2026-12-12), under About. Under it, for admins, **Manage**: rows with an icon, a title and a line under it, each opening its own sheet: Players, the game module's row (MLBB: Mobile Legends, heroes and portraits), Leagues (a New league row at the end), Season. Then **About**: the Version row and its sheet. Sheets opened from these sheets stack on top (`push`). Offline state appears only where it matters (8.5).

**Tablets and desktops (user decision 2026-12-17, from the "Arena on tablet and desktop" prototype, claude.ai/artifact/CMSuAr5VTEz3N8E7rPS6RX):** the phone layout is no longer stretched. Three sizes, by window width: **phone** under 700 (unchanged: bottom tabs); **tablet** 700 to 959 (an 84 px icon rail with small labels on the left, pages in one or two columns); **desktop** from 960 (two- and three-column pages; the rail stays 84 px up to 1279, from 1280 it is a 240 px side panel with the league and season on top, Play, Events, Stats, History, and you at the bottom, which opens Settings). The rules: **nothing hides that has room to show**: tabs on a page become the two halves side by side (Events with the Hall of Fame, a tournament's Overview with its Bracket), a list's detail opens beside it instead of in a sheet (Stats, History, Settings), and Play's spin setup sits next to the wheel. Quick picks stay sheets, at most 560 px wide and centred. On big screens text keeps its base size (the window scale stops at 1). Scrollbars in the web app are slim and in the theme (user request 2026-12-17): a 4 px thumb in `track` on no track, `textMuted` while hovered or held, no arrows. (Chrome drops this whole style, and shows Windows' own bar with arrows, wherever `scrollbar-width` or `scrollbar-color` is set: those are for Firefox only. Touch screens keep their own floating bar.) **Everything that swipes also drags with a mouse** (owner 2026-12-22: Your turn, a match's games, the two hands after a Peek), and Your turn's dots can be pressed: `src/ui/useDragScroll.ts`.

**Put right on tablets (owner 2026-12-19, over the paragraph above where they differ).** "You don't need to bring everything into the tablet, but ... put it in the right places": **Play is the wheel and nothing else**; spin setup is behind the same `sliders-horizontal` button phones have, and on tablets and desktops it opens as **a panel from the right** (`ui/SidePanel`: a scrim, a tap beside it or its ✕ closes it) with the same toggles applying at once, instead of sitting beside or under the wheel. **Sign in, welcome and change password show the Arena logo itself**, big, with ARENA under it ("you're not even using the proper logo"): on top on a tablet with the form starting right under it, on the left on a desktop; the word ARENA set huge over ink dots is gone, and the form's own small logo isn't drawn twice.

**On a real tablet (owner 2026-12-19, after installing the app on one; checked from here on in the Android app on a tablet emulator, not only a browser at tablet size).** With the tabs at the side, **the page itself stops above the system's bar** (phones have the tab bar there; a tablet's bar sat on top of Spin). **A field that phones show in a sheet is a plain field anywhere else** (`ui/SheetTextInput`): Gorhom's input outside a sheet throws, and Settings, which draws "Your name" on the page on a tablet, took the app down right after signing in. **The keyboard never covers what you type into:** the app draws edge to edge, so Android no longer shrinks the window; sign in and change password move above it, and lists under a search field (the hero picker's panel, side panels) add its height at their end (`ui/useKeyboardHeight`). **The tablet hero picker opens without the keyboard**; it comes when the search is tapped. The wheel's "Name vs Name" is the app's own text in the turning disc (three runs in one drawn line were laid over each other on Android), and VS leans by turning the word, not by an italic (Android cut the S off). **History is the list and the match; its filters are behind the filter button** in a side panel, drawn like spin setup (a row a player, role tiles three a row with their names, the hero search). **Spin setup's role tiles are drawn the same way** ("follow the same role design as the history filter"): an outline with the role's icon in its colour and its name, not a block of the role's colour; a role taken off the wheel is the same tile greyed and faded. **The match beside the list is drawn like the match page** ("a proper diagonal cut"): the two heroes' paintings either side of the round's diagonal, the left over the round's colour, each player's name, hero and kills under theirs, the loser greyed; one line under it, the two's head-to-head this season; an admin's edit and delete are behind one ⋮ in its corner, which opens the match's sheet (the two icons under it "were using too much space"). **Settings is one page** ("I don't know why you have an extra tab"; over the list-and-pane of 2026-12-17): You (face, season, recaps, account, appearance), then the groups phones have: Notifications, Power cards, **Admin panel** (Players, Leagues, the game's own rows such as Paintings), About, and Sign out last; a desktop sets the groups beside You, a tablet under it. What a phone opens in a sheet (Players, Leagues, Version) opens in a side panel, and a sheet opened from inside a panel is hosted in the panel so it shows over it. **Stats is the board, the rivalries and the record book; a player's page opens in a side panel** when they're tapped, not in a box under the page. **Played, on a tournament's page: a heading for each match (which match, who beat whom) over a card for each of its games** ("don't squeeze three games into one card"): both heroes and names, the kills, "Game 2 · Tank", the round's colour down the edge. **A played match opens as a page a game, swiped through**, with only the game on it: its two heroes, the kills, the cards played in it; no win rates, dates or match numbers there ("so much unnecessary information"). **A match of more than one game says "Best of 3"** on its bracket card, its fight card and its sheet.

### 8.1 Play (must fit one 390×844 screen with the tab bar, no scroll)

**Playing now (user request 2026-12-16):** from Start on Face-off until the match is saved or left, everyone's Play tab shows a card above the wheel: both players with their heroes, the tournament or the round, and how long it's been. It comes and goes live (SSE). Kept in `mlbb_live_matches` (V14); a player is in one at a time, saving from any phone ends it, and a forgotten one goes after an hour.

**The match being played is the server's (owner 2026-12-19: "a professionally done SSE"; V34).** One row is one match: its heroes, when it started, **each side's kills, who is marked the winner**, a `version` that goes up with every change, and who has it open to score it (`joined`). Nothing about a running match lives on one phone any more. *Who may do what:* a tournament match is started, counted, marked and saved by its two players and the admin; everyone else signed in watches it. A match off the wheel is scored by anyone who plays in the league, from one phone or several. *How a change travels:* the phone asks the server (Start, one kill more or less, the winner mark: ordinary requests, each checked); the server changes its row and records an event carrying the whole match; every open app gets it on the league's stream and puts it straight into its list of live matches (`games/mlbb/liveCache.ts`), with no refetch. So the count moves on every screen as it's tapped, two phones counting the same match add up (a kill is a step, not a total), and the card on Play shows the count. *Staying right:* a state older than the one held is dropped (`version`); a match that is over is never brought back by a late event; a list read from the server is brought up to date with every event that arrived while the answer was on its way (it can't put an older picture over a newer one); a dropped stream resumes from its last event, and a fresh one reads everything once. *The tap itself* shows at once: while this phone has changes on their way, the page shows its own running count and goes back to the server's when the last answer is in (`games/mlbb/useLiveScore.ts`). *Leaving:* whoever can score a match and has it open is on it (`…/here`); backing out takes you off, and the match comes down when nobody is on it; saving ends it for everyone, and the other phones' pages follow (a tournament match goes on to its next game, a match off the wheel closes with "This match ended on another phone."). *No signal:* the match is still played; the count stays on the phone, its changes wait and are tried again, saving goes through the offline queue as before, and if the server is back first the match goes up on the score the phone has.

**Nothing polls while the stream is up (2026-12-19).** The server takes off a player whose app went away without saying so (presence, open cards: a 5 s sweep that records the same event a leaving does), so no screen has to keep asking; a pick, a card, an arrival and a kill are all events. Each screen that used a timer (who is at a match, the watch page, the opponent choosing a card, the heroes before the reveal, the live matches) looks again by itself **only while the stream is down** (`core/league/streamStatus.ts`; the stream client reports a lost connection and replaces one that has been silent for a minute, since the server sends a heartbeat every 25 s). The 8 s "I'm still here" from a player's own match page stays: that is the phone telling the server, which a one-way stream can't carry.

**Watching a match (owner 2026-12-19):** everyone signed in sees where a tournament match is being played, and can open it to watch. A match is on from the moment one of its two players has its page open, before any hero is in: the page tells Arena while it's up (`PUT /v1/me/leagues/{l}/series/{s}/presence`, renewed every 8 s, gone after 20 s without one or at once on leaving; `tournament_series_presence`, V33; `tournaments/SeriesPresence`; event `tournament.presence`), and from Start as before. It's marked wherever the match is listed (`core/tournaments/live.ts` `useSeriesOn`: the "Playing now" on a Bracket poster, a green dot and an eye on its row in Rounds, where the other matches open by themselves while one is on) and on Play, where a card says **Picking now** with who's here until the game starts (`GET /v1/me/leagues/{l}/series/live`). Opening someone else's match shows the match page itself, read only (an eye in its header, nothing to press): each half says **Not here**, **Picking** or **Locked in**, and "Choosing a card" while that player has their cards open (one card back, never how many they hold); each card of the game shows the moment it's played, also one still waiting for its answer, with what it did; the rules cards put on the game stand in each half; once both heroes are in the smoke parts on them, and from Start it says "Playing now" with the minutes; when the game is saved the page moves on to the next game, and when the match is over it goes back to the tournament (`GET /v1/me/leagues/{l}/series/{s}/watch`: game, here, choosing, rules; the cards are the public feed). **A watcher never sees a hand** (owner's choice: hands stay hidden, so nobody watching can tell a player what the other holds), a hero before both are in, how many cards anyone holds or who holds what. From Start a watcher sees the game itself as it's played: the count on each side as it's tapped and who is marked the winner (owner 2026-12-19, replacing "not now" from earlier that day: watchers see everything but the hands). Starting, counting kills, marking the winner and saving stay with the two players and the admin, who watches the pick like anyone else; the server refuses anyone else (`NOT_YOUR_MATCH`).

**What's on now is over the whole app, not on the Play tab (owner 2026-12-19, testing it on a tablet).** "Not actually on the play tab, but rather in general the application ... and then I can just click on it": the Playing now and Picking now cards left Play. The cards float over every tab on every screen size, and a tap opens the match (to play if it's yours, to watch if not): across the top on phones, just under the header ("on the top bar somewhere, like as a popover floating"); the bottom right corner on tablets and desktops (`core/shell/LiveNow`; the game module draws it through the registry's `LiveBar`). Phones first had a thin line under the header instead; the owner found it ugly ("I want the same global popover that we did for tablet", 2026-12-19). **One card on every screen size**: a blinking dot (green: being played; yellow, `pending`, not the winner's amber: not started yet), the words "Playing now", "Picking now" or "Ready to play", what it is in grey (the tournament, or the role's round), and under it each player with their hero's portrait and name either side of the count. No eye or arrow. A smaller card for phones (dot only, small portraits, no hero names or minutes) was tried and dropped the next day (owner 2026-12-20: "the earlier design, which was the tablet copy, was much better"). **Before a game starts the portraits are question marks**, since nobody else is told a pick: "Picking now" has VS between them and Here or Not here under each name. **Your match that's ready to play is the first of these cards** (owner 2026-12-19; it was a card on the Play tab, "Both heroes in. Play it.", which is gone): a tournament match with both heroes in that nobody is playing, shown to its two players (and to the admin for anyone's) unless they're in a match already. It looks at every live tournament, a Challenge beside the tournament included. "Ready to play", the two question marks with "Picked" under each name, and a play button between them; a tap goes straight into the match behind its reveal, where Start is. Two cards at most, this one first. **The cards can be put away**: the X on a card leaves an icon in the header, with the same dot, that brings them back (the registry's `LiveIcon`, in `core/shell/Header` before the page's own actions). They come back by themselves when something else is on than what was put away, and when the app is opened again. **Since 2026-12-31 they don't stay, and they are "versus plates"** (owner, seeing the card lie over the new dice table until the X was pressed: "it just fucks up the whole thing"; he picked both from a page of three behaviours and two looks). They show for **five seconds**, a white line along the bottom of each running out, then shrink up into that header icon, which brings them back for another five; a swipe up sends them sooner (down on big screens, where they sit in the bottom corner and sink away). There is no X. The seconds only run while the cards can be seen: not under the launch animation and not under a page opened over the tabs (`core/shell/launched`, `useIsFocused` in `LiveNow`). The plate is ink (`#0B1120`) on every theme, like a stage, with two opposite corners cut and no box: the round's colour is its left half, solid, cut on the same diagonal as before, with print dots, brought down towards the ink only as far as white words need to read on it (so the red stays, the pale cyan and mint darken). The words and the dot on the left, the tournament (or the round, and the minutes) in grey on the right; the names big in Bebas; between them a slanted white play tile, VS, or the count. No portraits and no question-mark tiles: under a name is Here or Not here while picking, the hero's name while playing, and nothing when ready. **A card played while you watch lands full screen**, as it does for the two players ("a proper coming on top"), with no button, as big as the screen allows, and goes away by itself after 5 s; an answer lands first, then the card it stopped, again and broken; cards already played when you arrive don't land. **The watcher's list of cards played is a small log fixed in the top right on big screens** (newest first, the last six; "it's just logs"), not a block under the match; phones keep it where a player has their hand. **The full-screen card is bigger on tablets and desktops** for everyone (less air kept around it, up to 560 wide).

**A match of several games always shows the game that's on (owner report 2026-12-19: game two opened on game one's heroes, with Start):** the two heroes of a tournament match are never kept on the phone. The match page reads them from the server each time it opens (`useFaceOffHeroes` asks again on every open and the page only uses what came back since), the answer says which game it's for (`FaceOffHeroesDto.game`), and a game saved, undone or deleted refreshes every phone's heroes, hands and picks.
**Dice in place of the wheel (owner decisions 2026-12-31; this stands over the wheel described below, which is gone).** He found the flat wheel "completely out of place" beside the Lucky Lives dice and gave the idea himself: "one die as the role die" and the players on the others, "maximum 3 dice", the same tap to roll and the same staging. So:
- **The Play tab is a table, edge to edge** ("make it edge to edge the whole screen, so it has the header"): the table runs under the header and the tab bar, which sit on it see-through in the theme's own colours. **It follows the theme (owner 2026-12-31, after seeing it on his phone: "in light mode the Play tab remains dark", "you can even make the die a different colour if it's light mode"; this stands over "pale whatever the theme").** Dark theme: the dark stone table, dark dice, marks of light. Light theme: the table is the page itself (the page's own colour, exactly, with a little more light where the dice are, the ring a grey line in it and real shadows under the dice), the dice are pale stone, and a mark is ink: grey while the dice roll, the role's colour as the page writes it (`roleLine`) or the page's text for a name once they lie; the role's name lands written in its colour, with no glow, over the app's own dark Face-off button. A Lucky Lives roll keeps its night stage in both themes. One scene either way (`look` in engine.ts). The dice only change colours; the table by day is a second, plain surface that is not lit (table.ts), made only in the light theme and drawn once ahead with everything else, so nothing is built when the look changes and the dark theme draws exactly what it drew. Measured on the local site in software drawing, like for like: the dark table 23.1 frames a second at rest and 22.1 rolling before, 22.3 and 22.4 after; the light page 33.2 and 34.6 (it has no stone to light); the page's own work 0.7 ms a frame throughout. A boxed table "does not look nice in the tabbed area"; a mark behind every tab was tried and dropped ("the other screens already hide these things"). Only Play is a stage.
- **Three small worn dice hang far back over the engraved arena ring** ("not right in my face", "a bit dirty"), each standing on a corner and turning like a top: the one in front carries tonight's roles as icons in the roles' colours, the other two tonight's players' names in the same pale light (nobody has a colour of their own).
- **A name on a die is solid letters** (owner 2026-12-31: the outlined letters were "really hard to read"): the whole letter is lit, not a tube bent round its outline (`letters.png`, tools/dice/atlas.js).
- **A try-out of a Blender die (owner 2026-12-31).** A friend of his modelled a die in Blender from a brief of ours (worn stone, an iron frame); built in, it read as a crate, not a die ("it still does not look like a die"), so the app keeps its own. He asked to have it in Settings beside "Try the dice roll" to compare on his phone: **Try the Blender dice** (admin only) shows the last Play table's dice as that model on the night stage, thrown as often as wanted. The model is `tools/dice/model/die.glb`, unpacked by `node model.mjs` into `core/dice/model.ts` and three pictures, which are only fetched when the row is pressed (`model` in engine.ts swaps the three dice's shape and surface). It comes out again once he has decided; a second, plain rounded die is briefed.
- **The Lucky Lives dice made in Blender, as a try-out (owner 2027-01-01: "we're gonna only update the 9 lives die, with the new design of the blender, not the play tab one").** Made from scratch with him on a preview page: a rounded die with its marks really cut into it, near-black with bone marks in the dark theme and ivory with charcoal marks in the light, and a round tray with Arena's mark carved in its floor. The three hang in an uneven triangle and you look at them face to face; a tap drops them, the camera tips down after them, they knock about in the tray, and once they lie the camera comes in and each top mark, left to right, fills with colour as **enamel, not as a light** (he found neon "too bright and ... not complementing our dies"): a skull red, a number teal, swords green. Rings spread over the tray where a die lands and as each is counted; on three of a kind the carved mark fills with that roll's colour. It stands on the page's own colour in either theme, not on the night stage. **Settings › Version › Try the new Abdaal-made dice** (admin only; three fair dice, nothing saved) shows it. The real roll (`LivesRoll`) still throws the neon dice until he has seen these on his phone and says yes; then it passes `tray: true` and the try-out rows go. Play keeps its own dice: what those are to carry is not settled. In the code: `core/dice/tray.ts` is the scene, a second one in the same view as `engine.ts`; `tools/dice/tray.mjs` unpacks the two models and records 24 throws (`trayModel.ts`, `trayThrows.ts`). There is no picture to load. The marks are part of the shape, so a die is made to show what it must by how it is turned in its recording. No new native code: it goes out as an ordinary app update.
- **No Roll button** ("the boxy roll"): you tap the table, which says "Tap to roll" in the Lucky Lives lettering. The header, the tab bar and what's on now step out for the roll.
- **The roll:** the draw is made first (`drawSpin`, as before), then the dice are thrown to it. Every mark goes out as they are thrown ("when I start rolling, all of the colors are dead"), they roll dark, and they light one by one: the role first, then the two names left to right as they lie. The role lands in big letters with the pair under it, over **Face-off** and a quiet **Roll again** (Back puts the dice back in the hand). Face-off is a tap now, not a beat's wait: the result is a moment of its own.
- **How it is built (it must not lag; core/dice):** the app has one set of dice and one scene. For Play it lies **under the whole app** (`DiceHost` is the app's first view; `layTable` in host.ts) and the Play page is see-through over it (the navigator's own background is see-through; every other screen paints its own), so there is no second scene and nothing is built when the tab opens. For a Lucky Lives roll the same view is lifted over the app (by elevation on Android, never by zIndex: a view that changes its place in the order loses its drawing surface and the scene would be built again; the app under it takes no taps meanwhile, `UnderDice`). The dice are got ready at app start, the launch animation waits for them (2.5 s at most), and they are kept: measured in the Android app on the emulator, the scene is built once a start (about 0.9 s, under the launch animation) and never again, and the page's own work is about 0.7 ms a frame at rest and rolling; off the Play tab nothing is drawn. What a table's dice carry is only known in the app, so their faces are the sheet's blank one and each mark is a patch of two small sheets laid on it (`icons.png`, `letters.png` from tools/dice/atlas.js; marks.ts; one more draw a die). The scene only draws while Play is in view. On tablets and desktops the table's middle is the page's, beside the side panel. A phone that can't draw the dice gets a plain page with a Roll button, and with nothing to roll yet (no players, no roles) the page is the ordinary one with its hint.
- **Spin setup is "Roll setup"**, the same sheet and side panel.

Top to bottom (the wheel, until 2026-12-31):
1. **Season line** (one line, muted): "Season 1 · 46 matches · Rauf leads 21–8".
2. **Spin setup button:** a `sliders-horizontal` icon button near the wheel. It opens the Spin setup sheet (8.1.1).
3. **Wheel:** size is `min(screenWidth − 40, screenHeight − header − tabbar − buttons − ~120)`, clamped 220–440.
   - Outer ring: one flat slice per role in tonight's roles, in role fills, with small gaps between slices and the role name in white along the slice. No rim.
   - Inner disc: a plain surface showing the pairs (one slice per pair of tonight's players): "Name" in `text`, "vs Name" in `textMuted`, separated by hairlines.
   - Pointer: a small amber pointer at the top centre.
   - Hub: a circular button showing the `dices` icon when idle and the drawn role's icon (in its colour) when done. Tapping it spins, or after a draw goes to the face-off.
   - Animation: pick the result first. The outer ring turns clockwise about 5 full turns plus the offset; the inner disc counter-clockwise about 6. Duration 4 s, ease-out quart (`1-(1-t)^4`), with a small random offset inside the target slice. Light haptic ticks as slices pass the pointer. Honour Reduce Motion (jump straight to the result).
   - Pair labels on the disc: the name on top goes round the player list like a circle, so each player tops their share (3 players: A vs R, S vs A, R vs S; user decision 2026-12-12). Who stands on the left in Face-off is still a coin flip.
4. **Result** (after a spin): the role (icon + name in its line colour) and "Rauf vs Arsalan".
5. **Buttons:** before a spin, one full-width primary "Spin". After a spin, a `rotate-ccw` icon button (spin again) next to the primary "Face-off" (guests: opens the sign-in sheet).

Latest results are not on Play; they live in History.

#### 8.1.1 Spin setup (bottom sheet)
- Title "Spin setup", an `x` icon button to close, a "Done" button.
- **Players:** a toggle per active league player ("playing tonight"). Everyone is on by default.
- **Roles:** a toggle per active league role ("on the wheel tonight"). All on by default.
- **Fair draw:** one switch on top (3.7). Off by default.
- Both are kept **on this phone only** and never change the league (the admin edits the real lists in Settings). Done is disabled with fewer than 2 players or no role.

### 8.2 Face-off
**The match as a fight poster (user decision 2026-12-17, phones too):** the screen is two halves, one per player, side by side, with the round's role colour cut across on the diagonal. Each half is filled with that player's hero: **the 500 px painting faded at its edges, under a light screen of ink dots** (user pick "C", 2026-12-17: the full ink print hid the heroes; a hero without a painting gets the ink alone). **The admin can drop the dots for the whole league** (Settings › Manage › Ink over the paintings, off = the painting alone, "D"; `mlbb_league_settings.art_style`, V17, in the bootstrap as `artStyle`), their name in Bebas on top with the season record under it. Before Start the heroes are the picture (an empty half shows "Choose hero" and opens the picker). After Start each half's kill count stands huge at the bottom, in front of the print, and the whole half is the button: tap for a kill, hold to take one back (the mouse also gets + and − buttons on big screens). Tap a name to crown the winner: their name and count turn gold (a hero without a painting: its ink print too), the other half dims. "VS" and the head-to-head sit in the middle, the role and match number (or the tournament's title) on top, Save match at the bottom. On big screens the hero picker opens inside the half it is for. Text over the paintings: a soft scrim behind the title and VS everywhere; a glow behind text only in the dark theme and not on Android, which cut it off at the text's box and drew rectangles on the light page; the role sits on a small filled badge in its colour (user report 2026-12-17, light mode). In a round the picker's tiles carry no role badge, as the title already names the round; search results across roles keep theirs (user request 2026-12-17). The old plates below are replaced by this; their rules (record line, winner never worked out from kills, Fill from game, saving, undo, offline) stay.
- Top: a `chevron-left` icon button (back to the draw) and the title "Match 47 · Fighter round".
- **Two plates facing each other, left vs right, with "vs" between them** (the user chose this over a stacked layout). Each plate has:
  - the player name and season record ("21W 8L · 72.4%"), plus in-game name and rank when linked;
  - a **square hero slot**: empty shows "Choose hero" with a `plus` icon; set shows the portrait or initials tile (section 10) and the hero name under it;
  - the kills stepper: `minus` / value / `plus` icon buttons, clamped to the game's score range (0–5);
  - the mark-winner control. The winner's plate gets an amber edge and "♛ Winner"; the other plate dims to 55%.
- Between the plates: "vs" and the head-to-head ("11 – 3").
- **Fill from game** (connector on, either player linked): an icon button with the label "Fill from game" for screen readers. It opens a bottom sheet for the BattleID and fills both heroes, kills and the winner. The player still confirms and saves.
- **Save match** is the one primary button at the bottom, enabled only when both heroes and a winner are set.
- After saving: success haptic, toast "Match 47 saved. Rauf wins." with an **Undo** action for 10 s (hard delete), then back to a fresh Play. Toasts sit under the header so they never cover Spin or Save.
- If the save can't reach the server (no connection, server down), the match waits on the phone with its Idempotency-Key and syncs by itself (section 12): toast "Saved on this phone, will sync." A save the server rejects stays marked "Not saved" in History. Kept by user decision 2026-12-11.

- **Narrow plates (under 130px: small phones, split screen; user decision 2026-12-11):** no record line, no "Mark winner" button. Tap a player's name to crown them (♛ and the amber plate; tap again to undo); the hint reads "Tap a name to pick the winner." The winner is still always picked, never worked out from kills.
### 8.3 Hero picker (bottom sheet)
- Header "Hero for Rauf" with "Mage heroes" (the round's role, icon and colour) under it, a `shuffle` icon button (random hero of the round's role) and an `x` icon button.
- **Only the round's role is shown: no role tabs** (user decision 2026-12-11). Search covers every other hero.
- A grid of 64px tiles, **4 per row** on a 390px phone (more on tablets): the official portrait, or initials on the role fill ("Yi Sun-shin" → "YS"), with the name below. The currently chosen hero has an amber outline.
- Search field (with a `search` icon) at the bottom: typing searches all heroes, whatever their role.
- Tapping a tile locks it in and closes the sheet. If the other side has no hero yet, the sheet reopens for them after 250 ms.
- **No player's pick history, win rates or "go-to" heroes in the picker** (anti-counterpick). Changed by the owner on 2026-12-28 in one respect: **your own hand can be ranked**, best first, by each hero's win rate in the league's own 1v1 matches, every player's games together and all seasons ("the win rate is backed by all the matches that have been played by that hero in our 1 vs 1"); a hero the league hasn't played shows the game's ranked win rate instead, in grey. Never a number per player, and nothing about the other player's hand or habits.

### 8.4 Stats (calm, minimal reading)

**Stats in wins (owner 2026-12-19; the first version shipped that day, this one replaced it the same evening).** He asked what "6–2" meant, then: "I don't want to showcase the losses ... I can do the math by myself". So, over what this section says below: **the board shows wins only, in words** ("6 wins" big for the leader, "5 wins" on each row), with each player's latest results as squares and no label; no losses, and no line saying what it takes to move up. The leader's card is only as tall as its words, and **the season countdown over it is one quiet line** ("it has way too much height"). **The leader's hero is drawn as the match page draws heroes** ("the bit masking one, but give it more colours and link it to the ink setting"): its painting with the ink dots printed over it, or the painting alone when the admin turns Ink over the paintings off; it runs off the card's top, bottom and right and fades only towards the words (a painting fading in a round spot was tried and read as a blob on the light page). **Which hero follows a fixed rule** ("a proper logic ... not something by luck"; shared `faceHero`): the hero they've won with most this season; ties go to the hero whose role they win most often in (win rate over the rounds they played of that role, a two-role hero counting its better one), then the role they've won more rounds of, then the hero picked more, then alphabetical; no wins yet, their most picked. It ignores a hero picked as a face (`seasonHeroOf`). **A rivalry is between two people, so it shows their own faces, never heroes** (heroes' paintings were tried for a day: "what does that mean?"). It's a **tug** in one short row (`RivalryRow`): each face at its end with the name beside it, their wins against the other on either side of a leaning line, and the line stands where the wins put it, pushed towards whoever is behind, the ground won in amber; level, the line is in the middle with no amber. One line over the list says the numbers are wins against each other. **The record book is a small ledger** ("a small log book, not profile and everything all over ... concise, elegant", then his own layout): one thin line a record, the record on the left as its number and words ("3 wins in a row", "1 win without dying", "2 wins by one kill") and the holder's name on the right edge; no pictures, no big type; the longest losing run isn't shown (`BookRecord.key`, `count`). **The page that opens from Stats** ("too hectic"; only a player has one): **a player's page** opens on their wins in words with their win rate (no "1st of 3 in Season 2" line: "chill down with that"), and at the right, bare, a flame with their biggest win streak, burning while they're on a streak now, and K/D as small text under it ("I had fire in my mind, not a card containing the fire"); their latest results as squares; then **a radar of their win rate by role** (`RoleRadar`: one spoke a role in the wheel's order, the amber shape reaching as far as the win rate, rings at 25, 50, 75 and 100%, at each spoke's end the role's icon alone in the role's own colour with the rate under it, no name and nothing behind it ("it needs to be subtle"), a role not played greyed; "if it all spans out, he's really good at everything"); then the titles they hold now (my suggestion; he loved it and found plain lines "super ugly": each is a plate in the title's own colour with its border as a medallion, the name in the poster type and its defences), and their **best three heroes** side by side as portraits with their wins ("just list 3 top heroes"; won with most, then picked most). The row of tiles, the list of five heroes with bars, the line of wins minus losses, and the meters against each opponent and per role are gone. **A rivalry has no page** (owner 2026-12-19, after a day of versions of one, the last comparing the two players' radars: "it does not bring that much value ... the top one already explains all of the players"): its row on Stats opens nothing. Section titles are in the poster type. **Initials** in a face without a photo are in the poster type too, everywhere a face shows. **Pull to refresh** on Stats, History and Events with its Hall of Fame, on every screen size, asks for everything of the league again (`useLeagueRefresh`).
Reworked 2026-12-11 (user decision): the screen must stay readable on a phone as players are added. **Rule: no card on the overview grows by more than one row per player; pairs and full lists live in bottom sheets.** Season picker at the top (defaults to the current season): the `calendar-range` button opens a small menu under itself (owner 2026-12-22: it used to stretch across the window).

**Redone 2026-12-17 (user decision: the podium "isn't giving the value"; the cards below it were kept):** top to bottom:
0. **When the season ends** (user pick, 2026-12-17), current season only: "Season 2 ends" with the date on the left and a ticking countdown in Bebas on the right ("44d 09:12:05"). In its last 7 days it becomes a dark banner, edge to edge: "5 days left", the clock, the date and the race ("Arsalan needs 3 wins over Rauf to take it."). **Overtime** (user request 2026-12-17: any live tournament holds the season, not one in particular, and it should look as strong as the countdown): a season past its date with a tournament live gets the same banner, "OVERTIME" with the series left counting down ("5 left", "The final"), one mark per series of every live tournament (filled once played), and "Season 1 ends when the live tournament has its champion." Past its date with none live, it closes within the minute: "Season 1 is closing." (`seasonClock` in shared, `core/season/SeasonBand`.)
1. **The board:** the leader big (♛, name, the record in Bebas, their last 10 as squares, their hero printed in ink behind), then one row per other player: place, face, name, record, last 10, and **what it takes to move up**: "8 wins over Rauf takes 1st", the fewest wins in a row over the player just above that put them in front by the standings order (3.8). Tap a player for their sheet (on big screens, the detail pane).
2. **Rivalries:** every pair that has played, most played first: both faces, the score in Bebas (the leader's number amber) and one line, the most telling true thing about the pair (3.8). Tap one for **the rivalry**: both heroes big with the score, one line, **who owns which round** (a leaning tower: one slab per role played, pushed towards whoever leads it), the last six as hero pairs, and their record in matches decided by one kill.
3. **The record book** of the season picked (owner 2026-12-18: per season, not all time): most wins in a row, most wins without dying, the best record when one kill decides it (5 such matches or more) and most losses in a row, each with who holds it.
The season race and Most picked are gone. Rivalries on phones open in a sheet; on big screens the rivalry or player opens in a pane beside the list.

**Before 2026-12-17, kept for the record:**
1. **Standings:** the top three on a **podium** (re-added 2026-12-11, user decision): 2nd, 1st, 3rd from left to right on steps 2 / 1 / 3, solid steps that touch, each with a lit top face (amber only under the leader) and its place number set into it; on each step an initials circle (the leader's larger, amber-ringed, ♛ above) with a `flame` badge for 2+ wins in a row, the name and the **win rate only** (no record, no last five: user decision). Tapping a spot opens that player's sheet. 4th and below stay as rows: rank, name, flame, win rate, a chevron. Two players: two steps; one: one. **Faces (user decision 2026-12-12):** every player in Stats (podium, rows from 4th, the player sheet header) shows the round portrait of the hero they have **won with most** this season (shared `faceHero`: most wins, then most picks, then the role they play most, then the name; with no wins it falls through to most picked). Guests (portraits need sign-in) and players with no picks show their initials. "Plays most" in the sheet stays the most picked hero (`signatureHero`, whose ties now also go to the role they play most).
2. **Season race:** every player's wins minus losses after each league match, one smooth line per player (monotone curve through the real values, 1.75px) in their series colour (section 9.3), the leader drawn on top, across the full card width with only a hairline at zero. **No labels on the plot** (user decision: names beside the lines crowded it); who's who is one row under it, "● Rauf +13 ● Arsalan −4 ● Abdaal −9" (dot in the series colour, name and score in text colours, standings order). Touching the plot moves a marker and that row shows everyone at that match. Re-added 2026-12-11 by user decision.
3. **Rivalries:** the 2 pairs who have played each other most, as a **tug of war**: the leader on the left, both scores large at the ends, the rope split in the two players' series colours with a white tick at 50/50, and "17 played" under it. "See all" opens every pair, most matches first, in the same form.
4. **Most picked:** the top 4 heroes as tiles with "7 picks". "See all" opens every picked hero as ranked bars (amber wins, `track` losses).

**Player sheet:** "1st of 3 in Season 1", the record at scoreboard size ("21–8", ExtraBold) with "72.4% won", the last 10 as ten tall segments, their **biggest streak** ("Biggest streak: 11 wins in a row", and whether they are on one now), tiles for K/D, matches and most-played hero, then:
- **Season so far:** the one chart. A line of wins minus losses after each match, above zero tinted amber, below zero grey, the peak and latest value labelled. Tap a point for "Match 25 vs Arsalan, Won, now +16". (Chosen over a multi-player race: one series per sheet stays readable with any number of players.)
- **Head to head:** one row per opponent, a bar of the player's share and "11–3".
- **By role:** every role as a row (icon, name, bar, "80% (10)"), most played first; roles with no games say so.
- **Top heroes:** their 5 most picked heroes.

No player series colours anywhere in Stats now: amber means wins, `track` means losses.

**Removed (user decision, 2026-12-11):** win-rate rings, headline numbers, total kills, most played role (roles are drawn at random, so it only measures luck), best role, and and the hot streak card (folded into the standings rows and player sheets). K/D lives on the player sheet. (The season race chart was cut and then re-added in emphasis form, see above.)

All text stays `text` / `textMuted`; series colours appear only on marks (bars, dots). Tap a mark for the exact numbers. Honour Reduce Motion.

### 8.5 History
**Tablets and desktops (2026-12-17):** desktops show the filters as a column on the left, the list in the middle and the selected match on the right (both heroes big with the kills, the round, this season's head-to-head, and the admin's edit and delete); tablets show list and match, with the filter sheet. Phones unchanged.
- The league name in the header carries the season ("Season 1"); the header's right side has a `list-filter` button (an amber dot while a filter is on). The season is a select at the top of the filters (owner 2026-12-22; only with 2+ seasons; clearing the filters keeps it), not a button of its own. No page title, no free-text search (replaced 2026-12-11, user decision).
- **Filter sheet:** players (one: their matches; two: only matches between them), the result (one player picked: Won / Lost; two: "A won" / "B won"; cleared when the players change), the round's role as a row of role icons (tap again for any round; user decision 2026-12-12), a hero on either side (type to find). Changes apply at once; the button reads "Show 3 matches". Active filters sit under the header as removable chips. Nothing left: "No matches for these filters" with "Clear filters".
- **Rows are a scoreboard** (2026-12-11): each player with their hero beside them (round portrait or initials; small screens drop the avatars and keep the hero name), the score in a fixed centre column ("2 – 0", the winning number amber) so scores line up down the list, the winner's name amber with ♛ and the loser's muted. No match number on screen (read out). The round's role is a thin coloured edge on the left (and read out). Under the score: the time for matches saved in the app, or Waiting / Not saved. Day headers carry a count ("Today · 3 matches"). Seeded matches have no heading.
- With the connector on and the user's MLBB account linked, an `import` icon button opens **Import from game** (see section 11 for why this isn't built).
- The whole season is in the league data already (Play and Stats need it), and the list only draws visible rows, so there is no paging; revisit if a season passes several hundred matches.
- **Admin only:** swiping a row reveals `pencil` (edit: role, heroes, kills and winner, prefilled, in a bottom sheet; only changed fields are sent) and `trash-2` (delete, with a confirm step; soft delete, so the number stays taken). Screen readers get both as row actions. Opening one row closes the other.
- **Offline:** a quiet line "Offline: matches will sync" with a `cloud-off` icon under the title, shown only while offline. Queued saves sit at the top marked "Waiting to sync".

### 8.6 Settings
**Tablets and desktops (2026-12-17):** a list on the left (You, Notifications, the admin's Players / Leagues / Paintings, Version, Sign out) and the picked one in a pane beside it instead of a sheet; You is open by default, with your poster and a Share button beside it on desktops.
A grouped list, in this order. Groups marked *admin* are only shown to the admin. Guests see About and a Sign in row. **Built 2026-12-11** (milestone 10); the game's own groups (Roles, Mobile Legends) come from the module through the registry, so core never imports MLBB.
1. ~~**My game accounts**~~ dropped (user decision 2026-12-11): without match data from Moonton (section 11, step 1 result) a saved Role ID / Zone ID does nothing, so players don't enter one.
2. *Admin* **Players** (merged with Users, user decision 2026-12-11): one row per person in the league, with their sign-in status ("No login yet", "Can sign in as @rauf", "admin", "sign-in turned off"). An `ellipsis` menu holds everything about that person, and each action applies at once: let them sign in (username and role; the temporary password is shown once, with a copy action), reset password, make admin / player, turn sign-in off / on, sign out everywhere, remove from the league (their matches stay; removed people are listed with a restore icon). A field with `plus` adds a person, which creates the user and puts them in the league. **No reordering**: chart colours follow the order people joined.
3. ~~*Admin* **Roles**~~ removed: the roles are the game's own (Moonton's six), and the spin setup already chooses which ones a spin uses.
4. ~~*Admin* **Season**~~ removed (user decision 2026-12-17): the dates follow the game's cycle; Stats shows when it ends.
4a. *Admin* **Ink over the paintings** (MLBB, after Leagues; from the module's `AdminRows`): on, the match page shows the paintings under a light ink screen; off, the paintings alone. For the whole league. On big screens it is "Paintings" in the list.
5. *Admin* **Leagues:** a `plus` to create a league (game, name).
6. ~~*Admin* **Mobile Legends:** sync heroes now~~ (removed, user decision 2026-12-16: it runs by itself every week).
7. ~~**Data:** export season as CSV~~ (dropped for now, user decision 2026-12-11; the endpoint stays).
8. **About:** app version and "Game data and assets © Moonton." (No third-party credit: Arena is written from scratch, user decision 2026-12-11.)
9. **Signed in as Abdaal:** "Change password" and a `log-out` icon button. (Guests: "Sign in".)

There is no profile, no own-photo upload, no player-photo or hero-picture upload, and no display toggle for portraits.

---

### 8.7 Events (tournaments and titles, 2026-12-13)
- A fifth tab, **Events** (lucide `trophy`), between Play and Stats; Stats moves to `chart-column`. Design: the "Arena tournaments" canvas (claude.ai/artifact/QA7KhSHJ1CeNFVtWeE1GE9).
- **From here on, bigger flows are pages, not bottom sheets** (user decision 2026-12-13): a new tournament and a tournament itself are stack pages (`app/tournaments/new`, `app/tournaments/[id]`) with a back button. Sheets stay for quick picks.
- Events tab: the current tournament (its title in Bebas Neue, the defender if any, who's in, Join / Leave), the titles and who holds them, and past champions. Admin: a + in the header opens the new-tournament page.
- New tournament page (admin; redone 2026-12-17, user decision: always a surprise, no deadline): "Always a surprise" (dice) with "Arena draws the title and the format.", the module's bans (MLBB: banned heroes as small round portraits with a red ban badge and the name under, ending in a dashed + avatar that opens the hero picker; tap one to unban), and Announce pinned to the footer. The title is revealed after announcing, never chosen.
- Tournament page (user decision 2026-12-14): **three tabs once it has rounds: Overview · Rounds · Bracket** (user request 2026-12-17: the Rounds tab back; 2026-12-16 it had been folded into Overview). **Overview**: the title and defender, the champion when finished, how heroes work and the bans, "How it works", and for the admin of an announced one **Start the tournament**. **Rounds**: the rounds (next bullet); every played best-of match lists its games under it ("Game 2 · Tank", each side's hero and kills, the game's winner in amber; module `tournamentSeries.Games`), and a Your turn card of a best-of match says which game is on and the score. **Bracket** ("Standings" for a round robin), one full-height picture per format that follows every result (user decisions 2026-12-16; `ClimbTower`, `RobinTower`, `Throne`, `Poster`): **The Climb** as a tower: the throne on top (a crown in soft light, "Who takes it?"; then the champion in amber light), the final and the rungs under it as fight posters (role colour cut across, both faces, VS or the score with the kills; while the qualifier is on, whoever holds that place now, "1st now", and both players who could win the rung below), and everyone at base camp by place. Small dashed lines run from each player up to the match they enter: yours bright, a winner's amber all the way up, open ones flowing. A match being played says "Playing now". **Round robin** as its table climbing to the same throne: whoever is in front in a big card right under it, the others below, and on the line between two players what separates them ("2 wins behind", "Level on wins · 1–1 against each other, kills 9–6"); a decider stands between the leader and the throne. (A bar chart of wins was tried and hated.) Base camp and the round robin's footer open the table in a bottom sheet (a dot per match, W–L, kills for and against, their difference, and why someone on the same wins is ahead); a finished poster opens its match. Cards have 8 px corners. The big title shrinks into the top bar as you scroll and the tabs stick under it, with a fade so nothing is cut. (Tried and dropped: `@react-brackets/native`, which only draws left to right; branch `try/bracket-package`.) Before it has rounds, one page. Before: the title, "Defended by X" or "A new title", the format, status, entrants, Join / Leave for players, and for the admin Start, Crown the champion (override) and Cancel. Once live: the bracket. Round robin: the table and each round's games. The Climb: the qualifier table, then the ladder drawn bottom to top with the crown at the top. Every playable series has a Play button (its two players and the admin) that opens Face-off with the players and role filled in. Finished: the champion with ♛ in amber.
- **Rounds, on Overview since 2026-12-16 (redone twice 2026-12-14, the second time from mockups the user picked):** the current stage in one line (its name in Bebas, "2 of 6 played", a thin progress line; the champion with ♛ once it's over). **Your turn**: a swiper of fight cards, one per match on you, playable in any order (Rauf busy, Arsalan here: play Arsalan); ready matches first (both heroes in, so you can start right away), then the ones waiting on your pick, then on theirs; the next card peeks in, with dots. A card: the round and role (the role's colour on one half, cut on the diagonal), both faces with a pick badge (🔒 not yet, ✓ picked), "You" / "Picked" / "Not yet", a big VS, and the module's panel (MLBB: Pick your hero opens a bottom sheet with your three and Lock in; then your hero, only to you, with Change; once both are in, Play, which opens Face-off). The other players' open matches fold into one line ("2 other matches still to play") that opens to their rows (tappable for their players and the admin). **Played**: the round history, newest first: both heroes (the winner's with ♛, the loser's greyed), "Abdaal beat Rauf", the stage, role and series score, a › (no ✓: the heading says it, user decision 2026-12-16). Tap one for its details (user request 2026-12-16), a bottom sheet from the module (`tournamentSeries.Details`): the two heroes on the role's colour with the kills between them, the winner amber with ♛ and on the left, a best of 3 on the same card with a line of kills per match (no tabs, user decision; a player keeps one hero for all of it); under it the two players' **win rates** side by side for that season: against each other, with the hero they played, in that role's rounds, and all matches ("75%", "3 of 4"). The better side's bar is the bright one, never amber. The ladder keeps its order (each rung needs the one below); qualifier and round robin matches can go in any order. The standings live on Overview only. On the web the swiper uses CSS scroll snapping (React Native's snapToInterval doesn't carry over).
- **Face-off as a poster, and the smoke that carries you there (user decisions 2026-12-14/16):** the match page has the round's role colour on the diagonal and, above the fighters, a centred poster: the role badge and, in Bebas, the tournament's title with its stage under it ("Qualifier round 1 · Mage"), Match N in the top bar; a match off the wheel has "Match 47" in the poster and "Mage round" in the top bar. A long title shrinks to fit the width, then takes two lines. **The reveal starts on the screen you're on:** the role's slice sweeps over it and smoke rolls in (two real smoke textures in `assets/fx`, the role's colour running through), the page changes once it's covered (0.64 s), then **the match page's two halves slide in from the sides inside the smoke** (user decision 2026-12-17: no cards, "everything is there right in the screen"): the role-coloured left half and the right half, each with its hero's painting and the player's name on top (off the wheel, before heroes are picked, just the names). They meet on the diagonal at 1.45 s with a ring of light and a heavy haptic, and the smoke clears on the match page (2.9 s in all). (Before: the smoke parted on two hero cards, VS landed and a caption said "Heroes locked. Match on.") One clock drives it and the steps overlap, so nothing starts or stops dead. It plays on a layer above the navigator (`core/shell/Stage`), opened by `useOpenMatch` with the game module's `MatchReveal`; every way into a ready match uses it (wheel, Play card, Rounds, Events). Reduced motion just opens the page; if the animation stalls the match opens anyway. Back returns to where you were (guests stay on the wheel: Face-off needs a sign-in).
- **No pick page (user decision 2026-12-16):** heroes are picked only in the tournament's Rounds (the sheet on your card), changeable until the opponent has picked; once both are in, the button is Play and goes straight into the smoke. The Play tab's tournament card shows only a ready match. Opening an unready match (an old link, Pick on Events) lands on Rounds. The admin picks for a player without a login from that match's row in Rounds ("Pick for Arsalan"); in the admin's own match against one, the card's "Pick for them" has Arena pick, blind.
- **Tournament header and Overview (user decisions 2026-12-14):** the admin's options sit behind ⋮ at the top right, in a sheet: Start it now (announced; needs two players; otherwise it starts by itself), Crown the champion (live; opens Who won?), Cancel the tournament (red; confirms in its own sheet). They're no longer buttons on Overview, which keeps only the player's I'm in / Leave. How it works is a panel: closed it's one row with the format's gist, a tap opens the four steps.

**Hall of Fame (redesigned 2026-12-16; the cards were "messy"):** a wall, everyone once. **The King**, no box: their hero printed in gold ink with their name across the page; most titles won, then most held now, then the last one to win. Under it one line only you see: how many more titles and the throne is yours. **Titles:** each with who holds it, in gold; tap one for everyone who ever held it. **Empty-handed:** a grey name and one line of roast; holding any title takes you off it. No seasons (a season isn't an event) and no list of tournaments (the history icon has them).

### 8.8 Season recap and posters (user pick 2026-12-16)
- **Tablets and desktops (2026-12-17):** the recap as a landscape spread (the print on one half, the type the other; tablets: print on top); the poster at full height with Share and Save beside it. Sign in, welcome and change password: "ARENA" set huge on one side, the form on the other. The shared 1080 × 1920 picture is unchanged.
- **Look:** a boxing poster. Lines of Bebas Neue set as wide as the sheet (bars invert them) and the hero in ink dots: Moonton's portraits are only 100 to 150 px, and as halftone they stay sharp at any size. Always on the dark sheet, also in the light theme: it's a print. Gold only for the season champion, wins and titles; red only for the hero to let go of.
- **Recap** (`/recap/:seasonId`, MLBB module `SeasonRecap`): opens by itself, once per device, the next time a player of the league has the app open on a tab after a season ended (within 30 days); later from the profile. Pages, tapped through like a story: how it ended, your record (every match in order as a bar) with the longest run, your most played hero, the hero to let go of, your most one-sided rival (tally marks), the titles you took (crowned if still yours), your poster. A page with nothing to say is left out. **The recap roasts, the poster only brags.** Numbers: `seasonStory` in packages/shared. **Phase 6 (2026-12-18):** the season recap adds the hero that carried you (most wins; left out when it's your most played hero) and your tournaments (how many, the titles you won, else the finals you reached).
- **Tournament recap** (`/recap/tournament/:tournamentId`, MLBB module `TournamentRecap`, the same story player): opens by itself once per device for its players the next time they're on a tab after it ends (within 3 days; a season recap goes first); later from Recaps (owner 2026-12-18). Its last page is its poster to share (gold for its champion): the title, your name, how far you went and the hero that carried you, printed over that hero.
- **Recaps page** (`/recaps`, from the profile's one Recaps row; owner 2026-12-18: "a collection of all my recaps", no recap or poster buttons anywhere else): your poster on top (tap it to open and share it), then each season newest first: its recap once it's over and a row per tournament you played in it (♛ for the ones you won). Pages: how it ended (the champion, how they took it, the final's score), the final game by game (who started up, each game's winner and hero), your road (a qualifier or group stage before a knockout is one line), the hero that carried you, the game that got away (your closest loss, by the stored winner; only within 5 kills) and the cards played. Numbers: `tournamentStory` in packages/shared. No poster.
- **Recap motion (owner 2026-12-18: "a lot of animations"; `season/motion.tsx`):** each page is printed item by item: lines slap on from the side, a gold bar (a crown, a champion) is stamped down with a thud, other bars are rolled on, numbers count up, the match strip rises bar by bar, tally marks are drawn a stroke at a time, the hero's print presses in and drifts, a page you won bursts with gold dust behind its words, the page turns in from the side you tapped and its progress bar fills. Reduce Motion shows each page as it ends up.
- **Tournaments run by themselves, a day apart (owner 2026-12-18: "I want it to be automatic", "breaks to one day only"):** 23 hours after one ends Arena announces the next (its players in again; the push says it starts in an hour), and an hour later it starts by itself with whoever is in (`TournamentService.autoStart`, a job; fewer than two in: it waits for the admin). One the admin announces by hand still waits for his Start. `GET …/tournaments/next` gives `at`: that start, a day after the last one ended. The announced tournament's card counts down its last hour by the second.
- **Events between tournaments (owner 2026-12-18: "give me the countdown"):** no New tournament button on the champion card (Arena announces the next one itself; the admin's + stays in the wide header and the empty state when nothing is scheduled). The champion card (owner 2026-12-18): the card in the colour of the title's power-up kind (gold is the season champion's alone), a small face in its border on the left; on the right the title and one sentence that starts with their name ("Rauf beat Abdaal 2–1 in the final.", "Rauf is the first to hold it."). Under it the next one: a title fight or a new title, with a live hours : min : sec countdown to when it's announced (`GET …/tournaments/next` gives `at`: a day after the last one ended; null while one is open), each number dropping in as it changes; "Any moment now" once it's due. **The admin can skip the break (owner 2026-12-30):** on the countdown the admin has an "Announce now" button (`POST /leagues/:id/tournaments/next`); the next tournament is announced at once exactly as Arena would have announced it (the last one's players in again, starting by itself an hour later unless the admin starts it sooner), and the job left over from the break does nothing.
- **Button labels are short verbs (owner 2026-12-18):** Pick, Lock in, Play, Use, Join, Start, Crown, Save, Share; the context around a button says the rest.
- **Poster** (`/poster`, 1080 × 1920): your name, the two best true things about your season, the titles you hold. Under three matches into a new season it's still last season's. No logo or league name at the foot. Opened from the profile ("Your poster") and the recap's last page, not from the Hall of Fame (user decision 2026-12-16).
- **Sharing:** Android opens the phone's share sheet with a PNG (`expo-sharing`, so a **new APK**); iPhones and other browsers that can share files use theirs; the rest download it.
- Everything is drawn as shapes (`src/ui/press`: the letters are paths, the dots are round line ends), so the screen and the shared picture are the same drawing. Drawn once (2026-12-17): the press grows the whole print in (opacity and a slight scale) instead of animating every dot, dot spacing never goes under ~4 px, and computed prints are kept in a small cache so a page seen again doesn't recompute them.

### 8.9 Guide: heroes, items and emblems (owner 2026-12-24; canvas "Arena wild ideas", page "Heroes, items and emblems")
Asked for after two lost matches on builds: "something that can teach me about items, emblems and synergy with any hero". A simulator with win chances was drawn first and thrown out by the owner ("remove the simulations"); what is built says only what a thing **powers** and what is **wasted**, never a chance of winning. The hero picker's rule stands: no pick history or win rates anywhere here either.
- **Logic, not hand-written pages (owner: "is this all logical or copy and paste?"; 2026-12-25: "all of this needs to be dynamic").** A hero's skills come from Moonton with the hero sync (section 10), and so do Moonton's own words for the hero (`speciality`) and its durability. Rules read each skill's text (what it grows with, whether it counts as a basic attack, heals, shields, its cooldown, its damage type) and match it against our catalogue. A new or changed hero is right after the next sync with nothing typed. The rules are `packages/shared/src/mlbb/guide.ts` (`readHero`, `match`, `reasons`, `heroGuide`, `profile`, `facing`, `versus`, `thingGuide`), tested with made-up heroes; they are rules of thumb from text, not tested fights.
- **The catalogue** (`api/src/main/resources/mlbb/guide.json`, ours): the 54 items, 7 emblems and 26 talents, each with one plain line, its numbers, and tags the rules use (set off by a basic attack, by a skill, by magic damage; bigger heals; an effect that fades; dead in 1v1), pairs that go together or shouldn't, and **answers**: an ordered list of which item answers which fact about an enemy (`MAGIC`, `MAGIC_BURST`, `PHYSICAL`, `BASIC`, `MIXED`, `HEAL`, `BURST`, `PHYSICAL_BURST`, `TANK`), each with its reason; `only` marks an item bought for nothing else. This is the one hand-kept file: when the game changes an item, it is edited here and every app has it after the API deploys.
- **Way in:** a book icon in Play's header, signed-in players only (the skill texts and pictures are the game's). Pages over Play at `/guide` (MLBB module `Guide`, registry `GameModuleScreens.Guide`): **Heroes** (a search box and every hero, no role buttons: owner 2026-12-25 "I'll just search for a hero ... less clicky"; Items and Emblems behind two header icons), **a hero** (`/guide/hero/:id`), **a hero against an enemy** (`/guide/hero/:id/against/:enemyId`), **Items**, **Emblems**, and **one item, emblem or talent** (`/guide/thing/:key`).
- **A hero's page (redrawn 2026-12-25; canvas page "Hero page, by items"; owner: "what items suit him and what items to use if you are against him"):** the painting and the name in the poster face, the role as a small wordless badge top right, the skills as a strip of pictures under the name (tap: the Skills sheet), then five rows of pictures that each open one sheet, in this order:
  - **Build:** what goes with the hero, attack or defence alike ("maybe it could be all attack items, maybe some defence items as well"): the four damage items that power the hero most (no two that don't add up), then up to three defence items that do something for the hero's own skills (Oracle on a hero who heals); none when there is none. Each row is the name, its first three numbers and its price; the reason is one tap away. A **tank** (Moonton's role, or durability of 80 and up) turns it round: up to five defence items first, then two damage items (owner 2026-12-27, after Belerick was offered four mage items). A basic-attack hero whose kit speaks of "the next Basic Attack" and never of attack speed (Clint, Lesley) gets attack, crit and after-a-skill items, and items made for a stream of fast hits are half wasted on them. A skill that makes health from items bigger, or turns defence into power, is read and said in the item's reasons.
  - **Don't build:** what is wasted on the hero, one red reason per group with its items (up to four reasons of eight).
  - **When you face them:** what answers the hero as an enemy, one sentence about the hero per group ("Selena hits with magic.", "Arlott heals with Skill 2 “Vengeance”.") with the items that answer it, from the catalogue's answers. A skill that gives the hero lifesteal or spell vamp counts as healing (10% and up, or less when it stacks): "Edith gets lifesteal from Ultimate “Primal Wrath”." (owner 2026-12-27, after the page said Edith doesn't heal). A defence is only called useless ("Armour does nothing.") when none of the enemy's skills deals that kind of damage. Against an enemy whose skill takes a share of your max health, the fight page says to leave the items bought for health ("More health feeds it."). A tank's fight build is two damage items and three defence.
  - **Against an enemy:** the hero picker (search, every other hero) opens the fight page.
  - **Emblem:** the one recommended setup, never the full list: the emblem with its three talents hanging off it, each with its reason.
- **Never boots.** Boots are situational (owner 2026-12-25: "never mention boots"): no list above, no build for a fight and no skip list ever names them. They stay on the Items page.
- **Counters (owner 2026-12-27: "build the counter picks row from Moonton's hero data"):** a row on the hero's page, before Against an enemy, with the faces of the heroes the game names. Its sheet has two groups, **Countered by** first and **Strong against**, each with the game's sentence and the heroes; a hero opens this hero's build against them. Never in the hero picker, and never a win rate (hard rule). Redrawn the next day (owner: "just use the hero avatar", with a number as on the game's rank page): each group is a row of faces with how far the ranked win rate moves in that matchup under it ("+4.3%"), and no sentence; the game's sentences' heroes stand in, without numbers, until the ranked numbers have been fetched.
- **The guide inside the match (owner 2026-12-27/28, drawn first on the canvas "Guide in the match"):** on the match page while you pick, an icon button top right (list-ordered) opens **Your hand, best first**: each hero's portrait with its rank on the picture, the name, and its win rate at the right (the league's own; see the hero picker's rules above), nothing else; a tap chooses the hero. **Holding** a hero of your hand, or a half whose hero is in sight before the game starts, opens that hero's sheet with **tabs across** (he preferred them to a rail down the side): Skills, Build, Skip, Counters, Emblem, and **Fight** first when the other hero is in sight and the half is not your own: the other side's five items against this hero. Nothing is shown about a pick that hasn't been revealed; rows in this sheet are read, not tapped.
- **The game's own words (2026-12-27):** an item's page shows "In the game's words": its stat lines and full text as synced. **Battle spells** is a page behind a third icon on the heroes page: the twelve spells with the game's text. An **admin** sees a row under the search when a number of ours differs from the game's ("5 items differ from the game"), opening the list ("attack: ours 60, the game 65") to check in the game's shop; nobody else sees it. The credit line sits under the hero grid.
- **Skills are called by their slot** with the name in quotes: Passive, Skill 1, Skill 2, Ultimate (owner: names alone "get confusing really quickly"), everywhere a skill is mentioned. A hero with forms lists the base skills first and each form's after them, so the ultimate is the first long cooldown (30s and up), not the last skill, and a form's skills start again at Skill 1.
- **An item on a hero** (tap any item, emblem or talent; it opens over the list): its price and every number, **Why on <hero>** (up to three reasons built from the hero's skills: "It builds while Arlott keeps hitting, and Skill 1 “Dauntless Strike” is back every 8s."), then **Skill by skill** down a line, the ones it powers lit with the reason, and a verdict in the poster face ("POWERS 4 OF 5", "HALF WASTED", "WASTED", "DEFENCE").
- **A hero against an enemy:** both paintings either side of the match page's diagonal, both names in the poster face, then **Build for this fight**: five items, the hero's own best damage (with an item that cuts the enemy's healing or health when one suits the hero), then defence chosen by what the enemy does, one answer to each fact first; an item bought because of the enemy wears the enemy's small face. **Skip** lists what to leave in the shop and why ("Selena hits with magic. Armour does nothing."). Tap the enemy's painting to change them.
- **Parked:** lists of heroes a hero is strong or weak against. The owner's shared data is ranked 5v5 lists from a fan site; a trial of skill-text rules agreed with it about half the time, and so did Moonton's own counter picks, so nothing here says who beats whom. **3D hero models** are not used: the only source is a fan site's files taken from the game.
- **A thing's page:** what it does, what each of its numbers means, what it goes with, what not to pair it with, and the heroes it powers most (each opens with it on them). A talent that does nothing in 1v1 says so in red and lists no heroes.
- **Look:** ledger rows on the page with thin lines (no cards), small muted section labels, names in Bebas Neue, role colours on the role tiles and emblems (an emblem has no picture we may use, so it wears its role's icon). One column, 560 px at most, centred on tablets and desktops.
- **Not yet:** battle spells; opening a hero from your hand in a match; Moonton's wallpapers and its cut-out paintings (the hero record has a clear-background painting for about half the heroes).

## 9. Design system: "Scorecard"

A quiet, flat dark board: the wheel carries the colour, and amber only ever means a win. Inspired by the user's Wolke-Wallet app (flat neutral ground, layered surfaces with hairlines, small radii, grouped list cards, bottom sheets with a grab handle, calm motion) minus its gradient cards and pill buttons. Dark is the primary theme; every colour is a **semantic token**, so a light theme later is only new values.

### 9.1 Tokens (dark)
| Token | Value | Use |
|---|---|---|
| `bg` | `#111827` | screen background (not pure black: it smears on scroll and makes white text glare) |
| `surface` | `#1F2937` | grouped lists, sheets, plates |
| `surfaceRaised` | `#2A3443` | inputs, tiles, pressed rows |
| `border` | `#374151` | 1px hairlines and dividers |
| `track` | `#4B5563` | loss marks, empty bars, toggles off |
| `text` | `#F9FAFB` | primary text |
| `textMuted` | `#9CA3AF` | secondary text |
| `placeholder` | `#8B95A5` | input placeholders |
| `accent` / `onAccent` | `#F9FAFB` / `#111827` | the primary button (near-white; no brand colour competes with the wheel or the winner) |
| `winner` | `#FBBF24` | winner text, ♛, form wins, the pointer |
| `winnerTint` | `rgba(251,191,36,.12)` | winner plate and cell tints |
| `winnerEdge` | `#F59E0B` | winner plate edge, win bars |
| `danger` | `#F87171` | errors |
| `ok` | `#34D399` | success toasts, and the blinking dot of a match being played |
| `pending` | `#FDE047` (light: `#CA8A04`) | the blinking dot of a match still being picked for; yellow, never the winner's amber |
| `scrim` | `rgba(0,0,0,.6)` | behind bottom sheets |

Light values for the same tokens are previewed on the canvas's Brand frame, for later.

- **Type:** **Pulp Display** (user decision 2026-12-12, replacing Schibsted Grotesk; the one exception is the words on a power card, in Figtree since 2026-12-31, `fonts.card`; the owner holds the license for app and web use; files in `apps/mobile/assets/fonts`, loaded with `expo-font`). Scale 28 / 22 / 17 / 15 / 13 / 12 px; token weights regular / medium / bold / extraBold map to Pulp Regular / Medium / Semi Bold / Bold (Pulp runs heavy). Pulp has no tabular figures (its 1 is narrow), so digits in columns are not exactly equal width; places that must not shift keep a fixed-width box.
- **Radius:** `4` for controls (buttons, inputs, tiles, chips), `6` for surfaces (lists, plates, sheets' top corners); tightened from 6/10 on 2026-12-11 (user: "a bit less round"), full circle only for avatars and the wheel.
- **Spacing:** 4pt grid; 20px screen edges; 24–28px between sections; 44px minimum touch target.
- **Elevation:** `bg` → `surface` → `surfaceRaised` plus `border` hairlines. No shadows.
- **Icons:** **`lucide-react-native`** (with `react-native-svg`), stroke 1.75, 20–24px. One family everywhere.
- **Mark:** Clash, two crossed swords with an amber spark (section 9.3c), on `bg`. Wordmark "ARENA" in **Bebas Neue** (user pick 2026-12-12, open licence, `@expo-google-fonts/bebas-neue`), all capitals and evenly spaced; it appears on the launch and as the "VS" on Face-off and the History edit sheet.

### 9.2 Roles
| Role | Fill (the game's own role colours, owner decision 2026-12-30 on Rauf's proposal; black text and icons on them) | Icon (lucide) |
|---|---|---|
| Fighter | `#E8232E` | `swords` |
| Tank | `#A87040` | `shield` |
| Assassin | `#B07CFF` | `slice` (lucide has no dagger; closest blade) |
| Mage | `#3DE0FF` | `wand-sparkles` |
| Marksman | `#E8B73D` (was deep gold #A97C0F, 2026-12-12; pink #C53B92 before) | `crosshair` |
| Support | `#00FFA5` | `heart-plus` |
| Extra roles | `#0F7C84`, `#A33E6E`, `#4B6B8A`, `#6B7F2A`, `#B5523B`, `#3E7CB1` (by name hash; white text on these) | `circle-dot` |

- Text and icons on a role fill are black on a light fill and white on a dark one, whichever contrasts more (`onFill` in `src/theme/tokens.ts`), so a league's own colours stay readable.
- Marksman is a bright gold again (2026-12-30), close to the winner's amber on the dark theme; the winner is still the only thing with a ♛, and amber text, rings and edges stay the winner's alone.
- **Role line colour** (role text and icons on dark surfaces) = the fill mixed 35% toward white.

### 9.3 Chart series (player identity in charts only)
Six hues, validated on the dark card (`#1F2937`) for lightness band, contrast (3:1+) and colour-blind separation of neighbours; the first three also pass every pair (lines cross): `#338CED` blue, `#E76624` orange, `#00A888` aqua, `#9887EF` violet, `#0AAC23` green, `#E24D8B` magenta. No yellow, because amber means wins. Assigned by `league_members.sort_order`, never by rank (Seven Sins: Abdaal blue, Rauf orange, Arsalan aqua); a 7th+ player is drawn grey. Only on marks (lines, dots, bars), never on names or numbers. Replaced the Okabe–Ito set on 2026-12-11: its sky blue was too light and its dark blue under 3:1 on the dark card.

### 9.3b Light theme (built 2026-12-12)
Same roles, lighter values (`palettes.light` in `src/theme/tokens.ts`); every screen was rendered and checked in it.

| Token | Dark | Light | Why |
|---|---|---|---|
| bg | #111827 | #F3F4F6 | soft grey page |
| surface | #1F2937 | #FFFFFF | white cards and sheets |
| surfaceRaised | #2A3443 | #ECEEF2 | inputs, chips, empty slots: a step darker than the card |
| border / track | #374151 / #4B5563 | #E1E4E9 / #C5CAD3 | dividers / steps, off toggle |
| text / textMuted | #F9FAFB / #9CA3AF | #111827 / #5B6472 | muted is 6:1 on white |
| accent / onAccent | #F9FAFB / #111827 | #111827 / #FFFFFF | dark primary buttons, white text |
| winner | #FBBF24 | **#B45309** | amber text must darken to read on white (5:1); bright amber stays for rings and edges (winnerEdge #F59E0B) |
| danger / ok | #F87171 / #34D399 | #DC2626 / #047857 | same darkening |
| overlay / onOverlay | dark 72% / light text | white 84% / dark text | the kill-count strip on portraits |
| knobOff | #F9FAFB | #FFFFFF | off toggles read as off |

Role lines darken 25% toward black on light, and further in 10% steps while still too pale for a white card (lighten 35% toward white on dark). Chart series are unchanged (validated on white: all checks pass; violet is 2.98:1, relieved by its label). Role fills, hero tiles and the wheel keep white text on colour in both. Open question: the leader's ring and the podium's top face use `winner` (deep amber on light); they could use the brighter `winnerEdge` instead.

**Switching (built 2026-12-12).** The profile sheet's Appearance control: System, Light or Dark (System by default; the line under it says what System is right now). Styles are created once at start-up from `colors`, so the theme is fixed for a run: the choice is stored (MMKV, `appearance`; System = no value) and read synchronously in `tokens.ts` (`src/theme/appearance.ts`) before any style is created. Picking one that looks different restarts Arena (`Updates.reloadAsync()` in the app, a page reload on the web); one that looks the same is only stored. With Match my phone on, Arena follows the phone live: when the phone switches, it restarts into the new theme at once (`useFollowSystemTheme`), except on Face-off, where it waits until you leave so a match being entered is not lost. Web: an inline script in `index.html` (written by `build:web`) applies the choice before the app loads, so a light start never flashes dark: page colour, `theme-color`, and dark iPhone status bar text (`default` instead of `black-translucent`; not yet checked on an iPhone). **Android:** the APK has `userInterfaceStyle: "dark"`, so System means dark there; Light and Dark work over the air. Following the phone needs `"automatic"`, a native change: it changes the fingerprint, so it goes with the next APK build (phones on the old APK stop getting updates until they install it).

### 9.3d Hero faces (user decision 2026-12-12)
**Animated borders (owner 2026-12-18: "the main thing we're selling"):** a title's frame is now a border image made in the border studio (`tools/borders`: one theme file each, seamless 4 s loops, exported as animated WebP plus a still; `borders.json` says which title wears which). A border's box is 1.36 × the face's width and nothing is drawn outside it, so it never spills onto the page. Files live in `apps/mobile/public/borders/` and ship with the website (`/borders/<id>.webp`, `.png`, `-inner.webp`, `-inner.png`); the app loads them from there and caches them. A title's border id is the third part of its `frame` in `titles.csv` ("mane/amethyst/wild"), sent as `FrameDto.border`; the season champion wears `royal`, the only gold. Faces from 64 px move; smaller ones and Reduce Motion show the still; a player without a photo gets the border's own inner picture behind their initials; a border that can't be loaded falls back to the drawn frame. **Change border** (was Change title, in Your face): your face in each border you've earned, tap one to try it on, then Wear. **Only titles with a power-up are active** (20; the other 50 are retired until they get one). A player's face everywhere is **their own photo, else their initials, inside the frame of the title they wear** (user decision 2026-12-17; no hero faces). Photo: the profile sheet's "Your face" (tap your face): Add or change a photo (the phone's picker or the browser's file picker, then Arena's own square crop: drag and pinch; `expo-image-picker`, `expo-image-manipulator`, a new APK), Remove it; the admin adds one for a player without a login from Settings › Players. `PUT/DELETE /v1/me/photo`, `PUT/DELETE /v1/admin/users/{id}/photo`, `GET /v1/photos/{id}?v=` (signed in; guests see initials); `MemberDto.photo` is its version. Frame (V20): every title has one in the seed CSV (`frame` = ornament/colour: mane, turtle, thorns, sparks, crystals, aegis, wheel; steel, or its card's kind colour: amethyst luck, ruby rival, emerald role, sapphire guard), and last season's champion wears the gold laurel alone. You wear one at a time: "Change title" in Your face (`PUT /v1/leagues/{id}/me/wears`, `league_members.wears`: automatic, champion or a title you hold); automatic or a title you lost: the champion's gold, else your most recent title, else none. `MemberDto.frame`; `TitleFrame` draws it (core `Face`); under 40 px only a ring in its colour. The old hero face (`mlbb_avatars`, `PUT /v1/mlbb/me/avatar`) is no longer used by the app.

### 9.3c The mark, app icon and launch (2026-12-12)
**Clash** (user pick from six concepts): two swords crossed, a light one and a grey one (two players), an amber four-point spark where they meet (the win). On the light theme the light sword is dark steel (owner 2026-12-22: white vanished on the page); the launch animation is always on dark. One geometry in `src/ui/ClashMark.tsx` for the header mark, sign-in, welcome, the launch animation and the icon files (`assets/images`, drawn from the same shapes). Android: adaptive foreground inside the safe zone on the dark gradient, and a monochrome version with the spark cut out of the blades.

**Launch (user decision):** the native splash shows the spark alone (240 wide on #111827). Then `LaunchSplash` plays over the loading app: the swords swing in from their grips (380 ms, accelerating), clash on the spark with a heavy haptic, an amber flash, a ring and ten sparks thrown out, a small recoil, then "Arena" rises letter by letter in the centre; it fades out once the app is ready (about 1.4 s; never stuck: 6 s cap). Reduce Motion: the still mark and the word, then the fade. Built with Reanimated and react-native-svg (no new native module); the new icon and native splash image need the next APK build (the same build switches `userInterfaceStyle` to `automatic`, so System follows the phone on Android), the animation ships over the air.

### 9.4 Motion
Calm. Wheel 4 s ease-out quart; tab change a soft spring; bars and split bars grow in over 400–600 ms `cubic-bezier(.2,.8,.2,1)`; sheets use Gorhom's default spring. No count-ups, no glows. Everything off under Reduce Motion.

---

## 10. Hero images

**Priority on every tile:** the official portrait (signed-in users only) → initials on the role fill. There are **no manual uploads** (decided 2026-12-11).

**Paintings (user decision 2026-12-17):** Moonton's hero list also carries each hero's 500 px painting (`head_big`, with its background; all 134 heroes have one). The sync stores it like the portrait (table `character_art`, `GET /v1/mlbb/portraits/:id/art`, signed-in users only, `HeroDto.hasArt`); a server that has portraits but no paintings fills them once by itself. The app shows it in full colour, faded out towards every edge (never cut off in a line), on the match page (each half, cut along the role's diagonal), a rivalry's two heroes and History's selected match. **Made for phones (user request 2026-12-17, "properly efficient"):** the match page's ink ("C") is printed on the painting by the server, `GET …/art?ink=dark|light&v=<InkPrint.INKED_VERSION>` (dark dots for the light page, light dots for the dark; one 1000 px JPEG, ~200 KB, made on request, cached 30 days), so the phone shows one picture and draws no dots; the old per-dot painting grid (`/art/print`) is gone. Nothing stands in while it loads: the painting fades in once. Phones keep each painting as a file (`expo-file-system`, cache folder `hero-art`, named by hero, `HeroDto.artAt` and ink), so after the first time it opens at once and is fetched again only when Moonton's painting or the ink drawing changes (bump `INKED_VERSION` in InkPrint.java and useArt.ts together); the web relies on the browser's cache. Signing out deletes them. The ETags of portraits, paintings and prints are checked before the image is read from the database. Cutting the hero out of the painting was tested (rembg's anime model got 5 of 10 wrong) and parked; Moonton's own cut-out (`painting`) exists for only 17 heroes. The ink prints carry a light wash of the hero's own colours (`colorSize`/`color` on the print).

- **Built 2026-12-11. Our server is the only thing that talks to Moonton** (user decision): the hero sync reads Moonton's public hero list (the one the official hero page uses; no player login needed) and **stores heroes and portraits in our database**. The app only ever calls our API.
- **Sync:** monthly (1st of the month, 04:00 UTC) and on demand (`POST /v1/mlbb/heroes/sync`, Settings › Mobile Legends). One paged POST for the list (at least 1.5 s between pages), then each portrait that is **new or whose source URL changed** is downloaded once (250 ms apart) and stored as bytes in `character_portraits` (PNG/JPEG/WebP, max 1 MB). The 150px face crop (`head`) is used as is; all 133 take about 2.2 MB. A second sync with nothing changed downloads nothing (about 3 s). A failed download never stops the rest.
- **Two roles:** Moonton lists 35 heroes with two roles (e.g. Esmeralda: Tank, then Mage). We keep both (`primary_role`, `secondary_role`, migration V4); the picker offers a hero in a round of **either** role, and in a round every tile wears that round's role. Moonton's roles replace ours on sync (user decision: a hero can have two roles, so Moonton's are correct). Each role is matched to the game's six regardless of case; an unknown primary keeps the hero's current role, an unknown or duplicate second role is dropped, and a new hero with an unknown role is skipped (all logged).
- **Config (server .env, not the repo):** `MLBB_HERO_LIST_URL` (the POST URL; empty = sync off, initials only) and `MLBB_PORTRAIT_HOSTS` (the only hosts portraits may come from: https, no redirects, no other port). Independent of `CONNECTOR_MLBB`, which is for player accounts (section 11).
- Portraits are served by `GET /v1/mlbb/portraits/:heroId`, which **requires sign-in** (an explicit exception to the public `/v1/mlbb` reads), with a private 30-day cache and an ETag. `HeroDto.hasPortrait` tells the app when to ask. Guests see initials.
- **Phones:** `expo-image` sends the sign-in header and keeps each portrait in its disk cache. The web dev preview fetches through the signed-in client instead (an `<img>` can't send headers). The initials are always drawn underneath, so a slow or failed portrait still leaves a complete tile.
- **Skills (2026-12-24, for the guide, 8.9):** the same hero list carries each hero's skills (`hero.data.heroskilllist[].skilllist[]`: name, "CD: 8   Mana Cost: 70", the description with colour tags, an icon on the portrait host). The sync stores them in `mlbb_hero_skills` (tags stripped; several forms flattened in order with a repeated skill taken once, 16 at most) and downloads each new or changed icon like a portrait, drawn again at 144 px before it is stored (`IconShrink`: a few arrive over a megabyte, and the app shows them at 44 px). A server with no skills stored fetches them at start by itself. Items' and talents' icons are kept like the battle spells' (`MLBB_GUIDE_ICONS`, `key=url,…` by catalogue key, table `mlbb_guide_icons`). All served to signed-in users only.
- **Traits (2026-12-25, for the guide, 8.9):** the same hero record carries Moonton's own words for the hero (`hero.data.speciality`, e.g. "Charge", "Burst") and four ratings out of 100 (`hero.data.abilityshow`: durability, offense, ability effects, difficulty). The sync stores them in `mlbb_hero_traits` (V36; at most 8 words, read leniently, a hero whose record has none keeps what it had). The guide serves the words and the durability; the app reads "Burst" or "Finisher" as a hero who wants the kill in one combo, and a Tank or a durability of 80 and up as a lot of health. A server with no traits stored fetches them at start by itself.
- **The game's words (2026-12-27, for the guide, 8.9):** items, battle spells, talents and the seven emblem sets as the game itself words them come from the **Rone Arena API** (owner: "get items, spells and emblems through Rone Arena's API"), a free documented relay of the same official service our hero sync reads. Four reads every Monday at 05:00 UTC (and at start when a kind of them is still missing), one at a time, with our own User-Agent; stored in `mlbb_game_texts` (kind, the game's id, name, stat lines, text), never in the repository. On when `MLBB_GAME_TEXTS_URL` is set (its base URL ending in `/api`); `MLBB_GAME_TEXTS_USER_AGENT` replaces our User-Agent when set. Its terms ask for a visible credit, which the guide's first page carries: "Data from Rone Arena API. Game data © Moonton." It has no prices, no recipes and no spell cooldowns, and its text can lag a patch (Retribution still read as before its December rework): our own list stays, and the app shows an admin where the two disagree instead of overwriting anything. A difference the owner has checked in the game's own shop and found ours right is written into the catalogue as `settled` (the stat and the number the published text gives), and stays quiet until that text says something else: on 2026-12-27 Rapid Boots (55 in the game, 65 in the text) and Berserker's Fury (60, not 65). Not taken from it: win rates, counters and builds. Sources looked at and left: mlbb.io (no terms or API, its item page a year old), Liquipedia (forbids automated reading), the Fandom wiki (refuses it).
- **Counters (2026-12-27, for the guide, 8.9):** the same hero record carries `relation`: who the hero is strong against and who it is weak against, each with one sentence (`desc`) and Moonton's hero ids (`target_hero_id`, padded with zeros). The hero sync stores both lists in `mlbb_hero_relations` as they come (the ids are turned into our heroes when read); `assist`, who a hero teams up with, is not read: this league is 1v1. They are Moonton's own judgement of the 5v5 game, shown as its words, with no win rates.
- **Ranked numbers (2026-12-28, for the match screen and the guide's Counters):** each hero's win rate over the last seven days of ranked play, the five heroes that do best against it and the five it does best against, with how far the win rate moves in each matchup. From the Rone Arena API's hero statistics (one read for every hero's win rate, then one a hero for its counters: about 135 reads every Monday at 05:30 UTC, a second and a half apart, and at start when we have none); stored in `mlbb_hero_stats` by the game's hero id and served with the guide as `winRate` and `counters`. They are 5v5 numbers and are shown as the game's, never as this league's.
- **Accepted risk:** these are Moonton's copyrighted images. Caching them is fine for a private friends app, but **before any public App Store / Play Store release**, clear `MLBB_PORTRAIT_HOSTS`, empty `character_portraits` (`/mlbb/portraits` then returns 404), or get permission. Initials keep the app complete without them.

---

## 11. The MLBB connector

**Why our own.** Community APIs like Rone Arena (github.com/ridwaanhall/rone-arena-api, hosted at arena.rone.dev) are thin go-betweens: every request is forwarded to Moonton's own web services, the ones the official mobilelegends.com site uses. If players signed in through someone else's server, their session token would pass through it, and whoever runs it could act as them while the token is valid. So we copy the *logic*, not the service: our server talks to Moonton directly, and tokens never leave our infrastructure. **We never call arena.rone.dev in production.**

**What we learned from their source** (BSD-3-Clause, read 2026-12-11):
- The upstream **hosts and route names are encrypted in their repo** with the author's key. We can't and won't decrypt them; we capture the real addresses ourselves (step 1).
- **Request headers** they send to Moonton:
  - Hero/academy data: `Content-Type: application/json`, `Origin: https://www.mobilelegends.com`, `Referer: https://www.mobilelegends.com/`, a normal `User-Agent`, optional `x-lang` (e.g. `en`).
  - Account calls: `Content-Type: application/x-www-form-urlencoded; charset=UTF-8`, `Accept: */*`, the same Origin/Referer, and the session token in **both** `authorization` and `x-token` (raw JWT, no "Bearer "). Some battle-report calls also send `x-actid` / `x-appid`, with values taken from the official site's own requests.
- **Login flow:** (1) send code: form POST with `roleId`, `zoneId`; Moonton sends a code to the player's **in-game mailbox**. (2) login: form POST with `roleId`, `zoneId`, `vc` (code valid 5 minutes) → a JWT and a session token. (3) logout with the JWT. No password is ever involved.
- **Available with the token:** profile (name, level, rank, country, avatar, IDs), overall stats, seasons played, recent matches (cursor-paginated), **one match's full per-player breakdown** (heroes, kills, deaths, assists, result), frequent heroes, matches by hero, friends. Several are marked deprecated upstream; expect changes.
- **Hero/academy data:** JSON POST to `{host}{basePath}/{sourceId}` with `{ "pageSize": n, "pageIndex": 1, "filters": [{ "field": "...", "operator": "eq" | "hasAnyOf", "value": ... }], "sorts": [{ "data": { "field": "...", "order": "asc" | "desc" }, "type": "sequence" }] }` plus per-source selector keys. Answers include hero id, name, role, lane, and head/portrait/splash image URLs.
- **Rate limiting:** Moonton's firewall answers bursts from one IP with **HTML and status 405** instead of JSON. Treat `405 + text/html` as "slow down".

**Step 1 result (captured 2026-12-11, with the owner's own account, in the browser):**
- The official website's sign-in is a POST to its base API: `base/sendVc` (send the code to the in-game mailbox), `base/login` (code → session), then `base/getBaseInfo` (profile: in-game name, level, rank level, avatar, country, role and zone id) with the session in `Authorization` and `X-Token` and the site's `X-ActId` / `X-AppId`.
- **`sendVc` sits behind a human slider CAPTCHA** (Alibaba Cloud captcha) on the website. Our server can't send codes for players without getting past that bot protection, and **we won't build that**. So "Link my MLBB account" from inside Arena, as designed below, is **not possible** through the official website.
- **The official website has no battle records or match history** (its menu: Home, News, Hero, Videos, Gallery, Fan art, Tools › Hero ranking, Payment, Redeem). "Fill from game" and "Import from game" therefore can't come from the website either.
- Kept: manual match entry. **Player tags were built and then dropped** the same day (nothing to use them for). Possible later, only with the user's go-ahead: a player pastes the share link of a battle report from the game, if that page turns out to be public. Untested.

**Step 1: capture the real endpoints. A person does this once, with their own account. Do it EARLY (during milestone 2), because it decides whether the connector is possible at all.**
1. On a computer, open the official MLBB website pages that offer sign-in with the in-game code, battle reports and the hero list.
2. Open developer tools › Network. Tick "Preserve log" and filter by Fetch/XHR.
3. Sign in with your Role ID + Zone ID and the code from your in-game mail. Open your profile, recent matches, one battle report (use match 45, BattleID 495691682190375505) and the hero list.
4. For each request, write into `api/src/main/java/.../connector/mlbb/ENDPOINTS.md`: method, full URL, headers (**redact the token**), request body and a trimmed sample response.
5. Put hosts and paths in the server `.env` (`MLBB_AUTH_BASE`, `MLBB_DATA_BASE`, `MLBB_STATS_BASE`, `MLBB_ACADEMY_BASE`, route names). Don't commit them.

**Step 2: build `connector/mlbb/` inside the Spring API, implementing `GameConnector`.**
- `MlbbHttpClient`: one `RestClient`, the headers above, an honest fixed `User-Agent: Arena/1.0 (+https://arena.abdaalrana.com)`. **No rotating fake user agents, no spoofed `X-Forwarded-For`.** 15 s timeout. On `405 + text/html`: wait 60 s, retry once, then throw `UpstreamRateLimitedException` → API `503 UPSTREAM_RATE_LIMITED`.
- `MlbbRequestGate`: a fair single permit with a **minimum 1.5 s gap** between upstream calls, so a burst of requests never reaches Moonton faster than one per 1.5 s.
- `MlbbAuth`: `sendCode(roleId, zoneId)`, `login(roleId, zoneId, vc)` → `{ jwt, token, expiresAt }` (expiry from the JWT `exp` claim), `logout(jwt)`.
- `MlbbAccount`: `profile`, `seasons`, `recentMatches(seasonId, cursor)`, `matchDetail(battleId)`, `frequentHeroes`. Map raw responses into our own validated records; store raw JSON in `connector_debug` for 7 days.
- `MlbbHeroes`: `syncCharacters()` pages through the hero source and upserts characters (name, primary role, `external_id`, `remote_image_url`), then downloads changed portraits (section 10). Match names by normalised form (lowercase, strip spaces and punctuation: "Popol and Kupa", "Yi Sun-shin", "X.Borg", "Chang'e"). Log unmatched names; never delete ours. Runs **monthly** (1st of the month, 04:00 UTC, `@Scheduled`) and on demand from Settings › Mobile Legends.
- `ConnectorCache` (Postgres): hero list 24 h, profile 1 h, recent matches 2 min, **match detail forever** (a finished match never changes).
- `SessionCrypto`: AES-256-GCM with `CONNECTOR_TOKEN_KEY`, a random 12-byte IV per encryption, stored as IV || ciphertext || tag. Decrypt only in memory for a call.

**Step 3: database.** Already in section 5: `game_accounts`, `characters.external_id / remote_image_url / cached_image_path`, `matches.external_ref / source`, `connector_cache`, `connector_debug`. MLBB stores `external_id` as `"roleId:zoneId"` and the BattleID in `external_ref`.

**Step 4: our API endpoints** (generic; `:gameId` = `mlbb`).
| Method & path | Auth | Does |
|---|---|---|
| `POST /accounts/:gameId/link/start` `{ userId, fields: { roleId, zoneId } }` | P (self) / A | Calls `startLink`; the player gets a code in their in-game mail |
| `POST /accounts/:gameId/link/finish` `{ userId, fields, code }` | P (self) / A | Calls `finishLink`, encrypts and stores the session, saves profile fields. Returns the profile only, **never the token** |
| `DELETE /accounts/:gameId/:userId` | P (self) / A | Calls `unlink` and clears the session |
| `GET /mlbb/leagues/:id/connector/match/:ref` | P (member) | `matchDetail` through a linked member's session (cache first). Returns `{ characters: [c1, c2], scores: [s1, s2], winnerSide, durationSec, playedAt }` mapped to the league's players. `404 NOT_LEAGUE_MATCH` if both sides aren't league members |
| `GET /mlbb/leagues/:id/connector/recent/:userId` | P (self) / A | `recentMatches`, each marked `alreadyImported` if its ref exists in this league |
| `POST /mlbb/leagues/:id/connector/import` `{ userId, refs: [...] }` | P (self) / A | Creates matches in the current season (`source='import'`). Skips duplicates (per-league unique index). Leaves `role` empty |
| `POST /mlbb/heroes/sync` | A | Runs the hero sync now (built in 4b; the connector supplies the `HeroSource`) |

**Step 5: app features.**
1. **Settings › My game accounts › Mobile Legends:** "Link my MLBB account" → Role ID + Zone ID fields (hint: Profile in game, the numbers under your name) → "Send code" → "Enter the code from your in-game mail" → linked card with in-game name, rank and avatar → "Unlink". Copy: "Your login stays on our server only. Unlink any time."
2. **Face-off › Fill from game** (section 8.2).
3. **History › Import from game** (section 8.5).
4. **Official portraits** (section 10).
5. **Player cards in Stats:** in-game name and rank when linked.

**Step 6: security rules (must-haves).**
- Sessions are encrypted at rest, decrypted only in memory for a call, and **never** sent to the app, written to logs or returned by any endpoint.
- Redact `authorization`, `x-token`, `vc`, `roleId`, `password`, `refreshToken` and `Authorization` in all request logging (one logging filter for the whole API).
- Rate-limit `link/start` to 3 per user per 10 minutes, and `link/finish` to 5 tries per code.
- When a token expires or Moonton answers 401, set `status = needs_relink` and show "Needs re-linking" in Settings. Never retry silently in a loop.
- Feature flag `CONNECTOR_MLBB=on|off`. When off (or Moonton changes something), `GET /games` reports the connector as disabled, the app hides every connector button, and everything else works with manual entry.

**Step 7: terms.** This is unofficial use of Moonton's public web services. It can break without notice and may go against Moonton's terms. Linking is each player's own choice; keep it to the friends group.

**Acceptance for the connector.**
- [ ] A player can link, see their in-game name and rank, and unlink. The token never appears in the app, network responses or logs.
- [ ] Entering BattleID 495691682190375505 for match 45 fills Abdaal and Rauf's heroes and kills correctly. This settles the Julian question (Appendix A); fix the seed row if needed.
- [ ] Importing the same BattleID twice (even in different seasons) creates one match.
- [ ] With `CONNECTOR_MLBB=off`, the app shows no MLBB buttons and works normally.
- [ ] A burst of 20 requests never reaches Moonton faster than one per 1.5 s.
- [ ] A guest requesting `/mlbb/portraits/:id` gets 401.

---

## 12. Sync, caching and offline
- On launch: render from the MMKV-persisted React Query cache immediately, refresh the session in the background, then call the module's bootstrap (MLBB: `GET /mlbb/leagues/:id/bootstrap?since=<version>`).
- Subscribe to `GET /leagues/:id/events` (SSE, public). **Each event refetches only what it changes** (2026-12-17): core maps tournament, season and member events to its own queries (`useLeagueEvents`), the game module maps the rest through the registry's `eventKeys` (MLBB: match events → the bootstrap, edits also the season lists; tournament events → picks, bans, hands); reminders refetch nothing. **An event that carries the change itself refetches nothing**: the module gets every event first (`onEvent` in the registry) and puts a live match's new state straight into what it holds. Reconnect with backoff, resuming with `Last-Event-ID`: a resumed stream replays what it missed and refetches nothing; only a fresh stream (the app back from the background) refetches the whole league once.
- The saved cache is kept a week and thrown away when the app version changes (`persistOptions`: `maxAge`, `buster`); when storage is full the oldest query goes first. Signing out clears it, the saved copy and the module's device files (`forget`).
- Refetch on app foreground.
- Don't refresh the face-off screen under the user while they're entering a match (apply incoming data after save or back).
- Offline save: queue the match with its idempotency key and retry when online (after refreshing the session). Show "Saved on this phone, will sync" and a pending badge in History.
- No sync indicator in the header. Only while offline, History shows "Offline: matches will sync" and queued saves are marked "Waiting to sync" (8.5).

---

## 13. Deployment (the portfolio VPS)

Arena runs on the same Ubuntu VPS as Portfolio-Core-Api (its `CLAUDE.md` has SSH access and container names). Nothing about the portfolio changes.

**One-time server setup (milestone 2):**
1. **DNS:** an A record `arena.abdaalrana.com` → the VPS IP.
2. **Database:** inside the `portfolio_db` container, as a superuser:
   ```sql
   create user arena with password '<generated>';
   create database arena owner arena;
   revoke all on database arena from public;
   ```
   (No extensions are needed: usernames are stored lowercase instead of using `citext`.)
3. **Reverse proxy (done 2026-12-11):** host Nginx, site `/etc/nginx/sites-available/arena`, its source in `infra/proxy/nginx-arena.conf` (the Caddy snippet is unused and out of date). `/api/...` → `127.0.0.1:8081` with the prefix stripped; `/api/v1/leagues/*/events` unbuffered with a 1 h read timeout; `/api/actuator/` → 404; everything else is the web app with an `index.html` fallback. **Web deploy:** `EXPO_PUBLIC_API_URL=https://arena.abdaalrana.com/api pnpm --filter mobile build:web`, upload `dist/` to `/var/www/arena-<UTC time>`, point the `/var/www/arena` symlink at it (the previous folder stays for rollback).
4. **Compose:** `~/opt/projects/arena/docker-compose.yml` with one service `arena-api`:
   - image `<dockerhub-user>/arena-api:latest`
   - `ports: ["127.0.0.1:8081:8080"]` (host loopback only, so the proxy reaches it but the internet doesn't)
   - `env_file: .env`
   - volume `arena_uploads:/data/uploads`
   - joins the portfolio's Docker network as `external: true` (find its name with `docker network ls`; likely `portfolio_default`) so `portfolio_db` resolves
   - `restart: unless-stopped`, `-Xmx256m`. Check free RAM first (`free -h`); the portfolio backend already uses `-Xmx450m` plus Chromium.
5. **First start:** set the `ADMIN_BOOTSTRAP_*` vars, start, run the seed once (section 6.5), sign in on a phone and change the password, then remove the bootstrap vars from `.env`.
6. **Backups:** a nightly cron that runs `pg_dump arena` and tars the `arena_uploads` volume into the existing backups location. Keep 14 days.

**CI/CD** (copied from Portfolio-Core-Api's workflows and adapted):
- `deploy-api.yml`: on push to `main` touching `api/**`, `games/**`, `seed/**`: build with `api/Dockerfile` (context = repo root), push `arena-api:latest` and `:sha-<sha>` to Docker Hub, SSH to the VPS, `docker compose pull arena-api && docker compose up -d arena-api`, then wait for `/actuator/health` (via the loopback port) to report UP.
- `rollback-api.yml`: the same SHA-based rollback as the portfolio.
- Secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DEPLOY_SSH_KEY`, `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_COMPOSE_DIR` (`~/opt/projects/arena`).
- Branching like the portfolio: work on `dev`, and merging to `main` is the deploy.
- **Mobile:** EAS Build profiles `development`, `preview` (internal distribution: TestFlight internal / Android APK) and EAS Update for OTA JS updates. The API URL is set per profile at build time.
- **The website notices new versions (user report 2026-12-17):** Cloudflare passes the page through uncached (`Cache-Control: no-cache`, `DYNAMIC`) and the code files have new hashed names each deploy, so a fresh load is always current and no purge is needed. A page left open (an iPhone's home-screen app) never reloads, so when it comes back to the front (at most once a minute) it fetches `/` and compares the entry file it names with the running one; a new one offers "New version ready · Reload" (`useAppUpdates`).
- **The version goes up with every deploy (user decision 2026-12-17):** `app.json` holds MAJOR.MINOR (2.0), raised by hand for a big release. The website and app-update workflows run `infra/ci/stamp-version.sh`, which sets the last number to the merges into `main` since that change, in the CI checkout only: the merge that brings 2.0 is 2.0.0, the next 2.0.1. An API-only merge isn't deployed to the app, so the app skips that number. The version is outside the runtime fingerprint, so it never cuts installed APKs off from updates.

---

## 14. Milestones (do in order; ship only after all are done)

**Human tasks to start in parallel, early:** capture the Moonton endpoints (section 11, step 1), add the DNS record, and identify the VPS reverse proxy.

1. **Repo scaffold:** Maven Spring Boot app in `api/`, pnpm workspace with `apps/mobile` and `packages/shared`, `games/mlbb.json`, CI (`ci.yml`), `.env.example`, `infra/`.
2. **Shared stats:** pure TypeScript stats functions in `packages/shared` with unit tests that match section 3.8 exactly, including the "winner not derived from score" cases (matches 22, 30, 31) and both streaks.
3. **API foundation:** Flyway V1 schema, game-definition loader, auth (login, refresh rotation, logout, password change, bootstrap admin, must-change gate), admin user endpoints, read endpoints, seed profile, OpenAPI → generated client in `packages/shared`.
4. **API writes + live:** matches (numbering lock, idempotency, undo, soft delete), members, roles, characters, leagues, close season, media uploads (removed again in 4b), events log + SSE, CSV export, rate limits, error format, log redaction. Deploy to `arena.abdaalrana.com` (section 13) and run the seed.
4b. **Model and scope cleanup (before the app), done 2026-12-11:** Flyway V2 merges `people` into `users` (section 5.1) without losing data, renames match columns to `player1_id`/`player2_id`; `GET /people` → `GET /players`; admin "give a login" endpoint; remove the upload endpoints and `/uploads` serving; hero sync monthly + "sync now"; drop the cut stats from `packages/shared`; split API packages into core and `games/mlbb`; regenerate the client; migrate the VPS database.
5. **App shell (done 2026-12-11):** Expo Router tabs (lucide icons), the Scorecard tokens and Schibsted Grotesk, header (Arena mark, league switcher; no sync dot, no account chip), React Query + MMKV, the generated client with token refresh, sign-in, first-password change, guest mode, and the core/MLBB-module folder split.
6. **Play (done 2026-12-11):** season line, wheel with animation and haptics, the Spin setup sheet (tonight's players and roles), result and buttons. One-screen check on 390×844 and 360×740.
7. **Face-off + picker + save (done 2026-12-11):** plates, Gorhom bottom-sheet picker, steppers, winner, save, undo, offline queue, sign-in sheet for guests.
8. **History (done 2026-12-11):** list, search, season picker, admin edit (bottom sheet) and delete, pending badges.
9. **Stats (done 2026-12-11, reworked the same day):** overview cards (standings, hot streak, rivalries, most picked) that open bottom sheets: a player sheet with the season-so-far line, head to head and by role; all rivalries; all heroes. Season picker.
10. **Settings (done 2026-12-11; game accounts come with milestone 11):** game accounts, the admin groups (users and logins, players, roles, season close, leagues, Mobile Legends hero sync), CSV export, About, signed-in row.
11. **MLBB connector:** steps 2–7 of section 11: link, Fill from game, Import, security rules, connector acceptance checks. **Hero sync and stored portraits are done (2026-12-11, section 10)**; the hero list endpoint was found from the official hero page (no account needed). Account endpoints still need step 1 with a real login.
12. **Polish (done 2026-12-11):** a window-based size scale for all text, buttons, icon buttons and the tab bar (theme/scale.ts: 0.82–1.12 of a 390×760 phone, never under 44px touch targets; the phone's text size still applies), so split screen and pop-up windows stay usable. In small windows (scale < 0.9) the tabs show icons only, the wheel shows role icons, and Play drops the Spin button (tap the wheel; spin again sits in the header). The whole wheel is the tap target. The shared header carries the screen's context (a HeaderSlot the screen in view fills): the season under the league name on Play, Stats and History; spin setup on Play; search and a season switch (calendar icon, only with 2+ seasons) on History and Stats; no page titles. The Spin button stays on normal screens (tap the wheel or press it). One empty-state component, vertically centred (icon on a round plate with an amber spark, title, one short line, next step; "Go to the wheel" only on normal screens) for no leagues, load errors, no players, nothing picked, no matches, no search results and an out-of-date draw. Reduce Motion respected (wheel, pickers, sheets, portrait fade). App icon, Android adaptive icon (foreground, background, monochrome), splash (mark + "Arena") and favicon drawn from the Mark on #111827.
13. **Module boundary check (set aside 2026-12-11, user decision: shipping first):** confirm the core (API packages and app folders) has no MLBB imports, and write a one-page sketch of how a second module (e.g. Mafia) would plug in: its tables, endpoints and screens. No throwaway game is built.
14. **Ship:**
    - **Done 2026-12-11:** our own `Toggle` (src/ui) replaces React Native's Switch; the Season flow above; the History edit sheet redone (fits its content; the round as one row of six role icons; the History scoreboard layout with the live score in the middle; tap a portrait to change the hero, tap a name to crown the winner; kill steppers under each side; delete as a trash icon in the header with an in-sheet confirmation). History: admins tap a row to edit or delete it (the swipe actions are gone: in a mobile browser a swipe fights with page scrolling). react-native-gesture-handler stays, the bottom sheets need it. The browser address bar cannot be hidden from a page; opening Arena from the home-screen icon runs it full screen. Season race: scrubbing no longer reflows (the match label has its own line above the plot, names keep the standings order, values have a fixed width) and the touch is measured from the plot (on web it was relative to the SVG line under the finger). Hero picker: search moved to the top so the keyboard never covers it (Gorhom only moves sheets for the keyboard in the phone app), keyboardBehavior extend, taps go through with the keyboard open, a drag dismisses it. Text boxes: no browser focus ring; the box border lights up instead. Hero picker header: the random-hero button is gone; a round search button stretches into a fully rounded bar across the header (220 ms; the title and close icon fade; focused inside the tap so iPhone Safari raises the keyboard); the x at its right end clears it and shrinks it back; Reduce Motion skips the animation. Invite links for new logins and password resets (section 7). **2026-12-12, from the Android pop-up window:** Face-off crashed in the app (Hermes has no `crypto.getRandomValues`; the match key now falls back to Math.random). Compact wheel role icons are views over the ring (an icon nested in the SVG ignores its position on Android). The History edit sheet: the round is a selector in the header ("Mage round ▾", opens a role sheet), Save is a check icon beside a red trash icon, delete confirms in its own sheet, no bottom Save button; small windows drop hero names and use 40 px portraits; sheets opened from a sheet stack on top (`push`). History's edit and filter sheets open at 92% in small windows. Podium flame badge sits further out. **Updates:** the app checks for an over-the-air update at start and whenever it comes back to the front (at most once a minute) and offers "New version ready · Restart"; Settings › About › Version shows only "1.0.0"; tapping it opens a sheet (user decision 2026-12-12) with what is running ("Update 14", a plain count from the publish workflow's run number via `EXPO_PUBLIC_UPDATE_NUMBER`; "Built in" for the APK's own code; "Website" on the web), when it was published, and Check for updates (download, then Restart to update). Expo's update id is never shown. The same sheet holds Get the Android app (web, not on iPhones), with "© Moonton" at the right of its title, so About is a single row. Without it, expo-updates only runs a new update at the second cold start. **Face-off, tap to count (user decision 2026-12-12, every screen size):** pick both heroes, then Start locks them; a tap on a hero card is +1 kill (the count sits along the top of the portrait), a long press is −1 (with a haptic), a tap on the hero name changes the hero, a tap on a player name crowns the winner (stored, never derived from kills). No steppers and no Mark winner button. The header is "Match N" + the round icon, with one changing line under it ("Pick both heroes." → "Tap ▶ to start." → "Tap a hero per kill, a name to win." → "Ready to save."; errors in red). Start then Save: a round button at the top right in small windows, a full-width button at the bottom (like Spin) on bigger screens. Short windows shrink the portrait so the plates never climb over the header. **History edit sheet** the same way: tap a portrait for +1 (count badge on it), hold for −1, the pencil on it changes the hero, a name crowns the winner; compact portraits 52 px. **Play (2026-12-12):** the header subtitle is the next step ("Tap the wheel to spin" → "Spinning…" → "Tap for Face-off, hold to spin again"); the season line and the hint under the wheel are gone (Stats has the standings). The wheel is sized to the space minus its pointer, so short windows never clip it. After a spin the draw comes up in a sheet: role and "A vs B" on the left, a round ▶ (Face-off) on the right, the head-to-head only on bigger screens, no close icon (the backdrop or a swipe closes it). Holding the wheel spins again; bigger screens keep the Spin button, and after a spin it becomes a round ↻ (spin again) on the left with a wide Face-off button on the right (user decision 2026-12-12). History's edit sheet (2026-12-12, user: "I should be able to change everything"): a saved match is edited in one sheet (user decisions 2026-12-12: simple, no summary line, no extra sheets). The header is the match ("Match 47", "Today, 01:42 PM"; seeded: "From the imported season"). Then a card per player with a gap and a big **VS in Bebas Neue** between them; each card: the hero portrait with a pencil badge (tap it to change the hero), the name with a "Set as winner" / "♛ Winner" pill, and a kill box on the right (tap +1, hold −1); the winner's card is tinted. **Players can't be changed**: a match with the wrong players is deleted and entered again. The **round** is a role icon at the right of the header: tapping it fades "Match 47" out while the other roles slide out of the icon across the header (like the hero search), and picking one slides them back and the title returns; nothing else moves. Footer on one line: a round red trash button (delete confirms in its own sheet), then Save changes. The sheet fits its content (92% in small windows). Earlier: History's edit sheet: Face-off style cards (name on top for the winner, a square portrait with the count along its top, the hero name under it to change the hero), score in the middle, no close icon. Delete confirms in its own sheet, every screen size: "Delete match N?" with "It leaves History and Stats. Its number stays taken." under it and one red Delete match button; no close icon, no Keep it (swipe down or tap outside to back out). Light theme and the Appearance switch (System / Light / Dark, Settings › About) built 2026-12-12 (section 9.3b); following the phone on Android waits for the next APK build.
    - **Web app fixes (iPhones use it):** the Spin setup switches render broken on web (a white block with the knob pushed off the edge, labels cut off on the left of the sheet; seen 2026-12-11). Replace React Native's `Switch` with our own toggle in `src/ui` (track + knob from the tokens, `accessibilityRole="switch"`, the same on every platform) and use it everywhere. Then go through every screen and sheet on the web app in iPhone Safari sizes (375×667 and 390×844, home-screen mode with the safe areas) and fix what else looks off.
    - **Branch rule (done 2026-12-11):** `main` is protected: pull request from `dev` only, CI (`API (mvn verify)`, `Shared + mobile (typecheck, test)`) must pass, applies to admins, no force-push or delete, no approval needed (one developer).
    - **Auto deploy on push to main:** `deploy-api.yml` (tests, Docker Hub image, compose pull and restart, health check) and `deploy-web.yml` (typecheck, tests, `build:web` against `/api`, upload to a new `/var/www/arena-<time>`, switch the symlink, keep three, check the site). Both need the GitHub secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (a key only for deploys), plus `DEPLOY_COMPOSE_DIR`, `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` for the API.
    - **Android via Expo (decided 2026-12-12, free plan: 15 builds a month, updates for 1,000 monthly users):** project `@abdaalrana/arena` (owner `abdaalrana`), `eas.json` profile `production` = an APK (internal distribution, remote build numbers that go up by themselves, channel `production`, `EXPO_PUBLIC_API_URL` = `/api`). Expo keeps the signing key. `expo-updates` with `runtimeVersion: fingerprint`: `deploy-app-update.yml` ("Production: update the Android app") publishes every app change on main to the `production` branch, needs the `EXPO_TOKEN` secret; phones take it on the next launch, and only builds with the same native code get it (a native change needs a new `eas build -p android --profile production`). The APK is served at `https://arena.abdaalrana.com/arena.apk` from `/var/www/arena-downloads/` (outside the web folder); the web app's Settings shows "Get the Android app" except on iPhones and iPads. Invite links open the installed app (done 2026-12-12, user decision): `/.well-known/assetlinks.json` (written by `build:web`) names `com.abdaalrana.arena` with the signing certificate's SHA-256 `5A:C7:DF:67:…:4E:48` (read from the APK's v2/v3 signing block); Google's Digital Asset Links check confirms it. Only `/welcome` opens the app; every other link (the APK download too) stays in the browser. A phone that installed the app before the file existed verifies on the next install or update (or Settings › Apps › Arena › Open by default).
    - Workflow names: "Checks: API and app", "Production: deploy the API", "Production: deploy the website", "Production: update the Android app", "Production: roll back the API".
    - ~~An EAS internal Android build (APK)~~ see above against `https://arena.abdaalrana.com/api`; iPhones add the web app to the home screen.
    - Logins for Rauf and Arsalan from Settings; ~~remove `ADMIN_BOOTSTRAP_*` from the VPS `.env`~~ done 2026-12-12 (the admin had already set their own password; the API was recreated so its container no longer carries them).
    - The acceptance checklist below green.

15. **Tournaments and titles (added 2026-12-13, sections 3.9 and 8.7):**
    - **Slice 1:** title pool and seed, tournaments, entries, title holds, the draw, join and leave, start, crown, cancel, events; the Events tab and the two pages. Tests for the draw, defending, stripping and permissions.
    - **Slice 2:** formats (Round robin, The Climb), series and roles per round, playing them through Face-off, the bracket on the tournament page, finishing by itself.
    - **Slice 2b:** hero bans and hands (MLBB module, `mlbb_tournament_bans`, `mlbb_hands`, `mlbb_hand_picks`).
      - **Bans:** on the new-tournament page the admin can ban any number of heroes (user decision 2026-12-14). Banned heroes are never in a hand and can't be played in that tournament's matches. Bans can change until the tournament starts. **The game's own bans are on every tournament (owner 2026-12-18):** the heroes MLBB's 1v1 mode itself bans, so they can't be played in a match at all (Chip, Ling, Yin; `tournamentBans` in `games/mlbb.json`, by name), are banned in every tournament from the moment it's created: one the admin announces, one Arena announces by itself, and a challenge (`GameModule.onTournamentCreated`, in the same transaction). The admin can add bans but never take these off (saving bans keeps them); the new-tournament page shows them first, without the tap to unban (`standingBanIds` in the MLBB bootstrap). When Moonton changes its 1v1 bans, change the list; tournaments already created keep what they had.
      - **Blind pick from a hand of three (user decision 2026-12-14, replacing dealt heroes):** each player gets a private hand of 3 per series: the series' role (primary or second role), never banned, never one this player has played earlier in the tournament (refilled from the role, then from any hero, if it runs short). Only that player sees their hand (the admin too, but only for a player without a login, who can't sign in to pick). They pick one, blind, and can change it until both have picked; then the heroes are set. Everyone sees who has picked, never what: "Rauf picked · Abdaal not yet" on the Rounds row, the Up next card and the Play card, with a **Pick** button for a player who hasn't (the admin gets **Open**). The admin playing someone without a login never sees that hand: **Let Arena pick for them** picks one of their three at random, blind (`OPPONENT_HAND`). Opening the match before both have picked shows the Pick your hero page; once both have, the smoke clears on hero vs hero and the match screen opens with both filled in and fixed. A best-of-3 plays the same two heroes every game. The server only accepts the picked heroes. (Earlier versions: a hand of 3 whose both hands reached Face-off, so the other player's options showed; then one dealt hero with no choice. Both replaced.)
      - Face-off shows the tournament and the stage under the match number. Play shows a card for your next tournament match (any playable one for the admin) that opens Face-off.
    - **Slice 3:** titles worn under the name, the Hall of Fame, Stats as legacy (power ranking, record book), push notifications (built 2026-12-14, section 3.10; the Hall of Fame too).

### Acceptance checklist
Run 2026-12-12 against production (read-only) and a local copy (anything that writes). All 13 pass (live updates were missing in the app and were added the same day).
- [x] The seeded season shows Rauf 21–8, Arsalan 14–18, Abdaal 11–20, the head-to-head values, and the hot streak "Arsalan has won 3 in a row" / season best "Rauf, 11 wins" (section 3.8). *Production as a guest: all three records, head to head 11–3 / 9–8 / 10–5, Arsalan "now on 3", Rauf "biggest streak: 11 wins".*
- [x] Spin to saved match takes under 30 seconds and needs no scrolling on the Play screen. *Play fits 390×844 without scrolling; spin to saved is 9 taps (spin, Face-off, hero, hero — the picker opens the other side by itself — kills, winner, save) with 3.6 s of wheel time. Not timed with a person.*
- [x] A match saved on phone A appears on phone B within 2 seconds (SSE). *Fixed 2026-12-12: the app now listens (shared `openEventStream` over XMLHttpRequest, so web and Android alike; `useLeagueEvents` in LeagueProvider refreshes every cached query holding the league id, global kinds refresh all; dedupe by id, 250 ms batch, Last-Event-ID resume, 1-30 s back-off, a fresh request every 10 min, closed in the background). Locally phone B showed the match 0.7 s after phone A saved.*
- [x] No player name is ever coloured in the UI; the winner is amber with a ♛. *Names use the text colours everywhere (podium, rows, History, race legend beside a coloured dot); only the winner/leader is amber with ♛.*
- [x] The picker shows no pick history. *Names and portraits only.*
- [x] Undo within 10 s frees the match number; an admin delete leaves a gap. *`undoWithinTenSecondsFreesTheNumber`, `undoIsOnlyForTheSaverInsideTheWindowOnTheLatestMatch`; the delete test asserts the gap.*
- [x] Closing a season keeps the old one viewable and starts at Match 1. *`closingASeasonStartsANewOneAtMatchOneAndKeepsTheOld`; locally Season 1 stayed readable as "Season 1 (ended)".*
- [x] A new player or role added in Settings appears on the wheel, picker, stats and history without an app update. *Locally a fourth player appeared on the wheel (6 pairs) and in Stats at once. Roles now come from Moonton (the roles editor was removed).*
- [x] A second league (even of the same game) can be created and switched to; its data never mixes with Seven Sins. *Locally "Weekend Cup": switcher in the header, empty Stats and History.*
- [x] A guest can browse everything but can't write anything; every write endpoint returns 401 without a token and 403 for the wrong role. *Production: 9 write routes return 401 for a guest, reads 200; `onlyMembersAndTheAdminCanSave`, `playersCannotUseAdminRoutes` for 403.*
- [x] A new account must change its password before doing anything; a reused refresh token signs out that device. *`PASSWORD_CHANGE_REQUIRED` gate test; `refreshRotatesAndReuseEndsTheWholeSignIn`, `otherSignInsSurviveWhenOneIsRevokedByReuse`.*
- [x] Passwords, tokens and MLBB codes never appear in logs. *Production API log and Nginx access logs: no JWTs, Bearer headers, refresh tokens, temporary passwords or invite fragments; "password" appears only in route names.*
- [x] The portfolio site and API keep working unchanged after Arena is deployed. *abdaalrana.com 200, its public API endpoints 200, its containers never restarted, its Nginx files untouched since March and October.*

---

## 15. Testing
- **`packages/shared`:** unit tests (Vitest) for every stat in section 3.8 using `seed/mlbb/matches.csv` and the reference table; they must match exactly.
- **API:** JUnit 5 + Spring Boot Test + **Testcontainers (postgres:17)** + MockMvc. Cover:
  - the permission matrix (guest / player / admin / wrong league) for every write endpoint
  - login rate limit, refresh rotation and reuse detection, the must-change-password gate, the last-admin guard
  - match numbering under concurrent saves (20 parallel saves → 1..20, no duplicates)
  - idempotency, undo (frees the number, `UNDO_TOO_LATE`), soft delete leaves a gap
  - season close in one transaction, list replace with soft-deactivate
  - SSE delivery, seed idempotency, and that responses and logs contain no secrets
  - connector: a fake upstream (MockWebServer or WireMock) for the 405-HTML back-off, the 1.5 s gate, `needs_relink` on 401, and encryption round-trip
- **App:** component tests (Jest + React Native Testing Library) for the picker rules (no history shown, auto-open of the other side), face-off save enablement, and guest gating. One **Maestro** end-to-end flow: sign in → spin → face-off → pick heroes → kills → winner → save → appears in History and Stats.

---

## 16. Quality bar and accessibility
- The Play screen fits without scrolling on a 390×844 phone with the tab bar showing (also test 360×740 Android).
- Every touch target is at least 44px. Body text contrast is at least 4.5:1.
- Identity is never by colour alone: chart legends plus labels at the line ends; the winner has both amber and a ♛.
- Screen-reader labels on the wheel hub, steppers, tiles and charts (charts get a text summary).
- Respect Reduce Motion everywhere.

---

## 17. Ideas parked for later
- Rematch button after saving.
- Night recap card (tonight's results, player of the night, streaks), shareable as an image.
- Streak flame badge at 3+ wins in a row.
- Read the result screenshot automatically (OCR on score, kills and BattleID) to prefill the match.
- Per-league admins, if other friend groups ever run their own leagues in Arena.

---

## 18. Open items (answer before or during the milestone named)
| Item | Needed by | Owner |
|---|---|---|
| Capture Moonton endpoints (section 11, step 1) | Start now; needed by milestone 11 | Abdaal |
| Confirm the heroes in matches 45 (Julian?) and 46 (Vale?) via the BattleID test | Milestone 11; fix the seed row if wrong | Connector |
| ~~What reverse proxy runs on the VPS~~ **Nginx on the host + certbot** (Cloudflare fronts jobhunt.abdaalrana.com). Arena site added 2026-12-11, HTTP only until DNS exists | Done | |
| ~~Free RAM~~ 7.6 GB total, ~6 GB available: fine | Done | |
| Docker Hub username: `abdaalrana` (same as the portfolio). The VPS currently runs an image loaded by hand; CI pushes take over once the GitHub repo and secrets exist | Repo setup | Abdaal |
| ~~DNS A record `arena` → VPS, then certbot~~ Done 2026-12-11 (Cloudflare proxied; certificate with `--no-redirect`, port 80 serves the same site). Web app in `/var/www/arena` (a symlink to a timestamped folder) | Done | |
| Set `ADMIN_BOOTSTRAP_PASSWORD` in the VPS .env, restart, sign in, change it, remove the bootstrap lines | Before first sign-in | Abdaal |
| Nightly backup of the `arena` database and `arena_uploads` volume (section 13 step 6) | Before real use | Not set up yet |
| ~~Milestone 4b cleanup~~ done 2026-12-11: V2 applied on the VPS (backup in `~/opt/projects/arena/backups/`) | Done | |
| ~~Apple developer account~~ Not buying one: iPhones use the web app from the home screen | Decided 2026-12-11 | |

---

## Appendix A: Seeded season (`seed/mlbb/matches.csv`)
"Season 1", 46 matches. Columns: `match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills,battle_id` (`battle_id` added in v2, empty except 44–46). Kills are each side's kills; the winner is recorded, not derived (see matches 22, 30 and 31). Matches 44–46 were read from result screenshots: Moskov, Clint, Minsitthar and Xavier are confident; **Julian (45) and Vale (46) are best guesses**. BattleIDs to store as `external_ref`: 44 = 495043812143576675, 45 = 495691682190375505, 46 = 496228020526431626.

## Appendix B: Heroes (`seed/mlbb/heroes.csv`)
133 heroes with their primary role, from a 2026 hero list (MLBB S42). Columns: `name,role`. Official spellings ("Chang'e", "X.Borg", "Popol and Kupa", "Yi Sun-shin"). New heroes arrive through the connector's monthly sync, "sync now", or the admin.
