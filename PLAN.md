# Arena: build plan (v2)

**Arena** is a place for friends to track their games against each other, across **multiple games**. Each person can **connect their accounts from different games** (MLBB first, others later), and Arena keeps leagues, seasons, head-to-heads and stats for every game in one app.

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
| Hosting | Caddy in our Compose | **`arena.abdaalrana.com`** behind the VPS's existing reverse proxy; same GitHub Actions → Docker Hub → SSH deploy as Portfolio-Core-Api |
| Repo | pnpm monorepo | **One mixed repo**: `api/` (Maven) + `apps/mobile/` + `packages/shared/` (pnpm workspace for the JS side) |
| Auth | No accounts, shared league PIN | **Username + password accounts**, created by the admin. One account per player, one global admin. **No PIN.** Guests can read |
| Undo | Soft delete; the number stays taken | Undo within 10 s **hard-deletes**, so the next save reuses the number |
| Hot streak | Unclear (said "longest", defined "current") | **Both**: current streak as the headline, season best underneath |
| Official hero portraits | Contradictory | **Downloaded and cached on our server** by the connector; served to signed-in users only |
| Match numbering SQL | `select max(...) ... for update` (Postgres rejects this) | Lock the season row, then read the max (section 5.2) |
| BattleID uniqueness | Per season | **Per league** |
| Timestamps | `timestamptz` | `timestamptz`, **JVM and Hibernate pinned to UTC**. This avoids the naive-timestamp problem that forced Portfolio-Core-Api to pin `TZ=Asia/Bahrain` |
| Release | 12 milestones with an MVP cut suggested | **Everything ships together** (section 14) |

---

## 1. Decisions at a glance

| Topic | Decision |
|---|---|
| Client | React Native with Expo (managed workflow), TypeScript strict, Expo Router |
| Bottom sheets | `@gorhom/bottom-sheet` everywhere a sheet is used (hero picker, edit match, Fill from game, sign-in prompt) |
| Server | Spring Boot 4.2.x, Java 21, Spring MVC with virtual threads, Spring Data JPA, Flyway, Spring Security (JWT), springdoc-openapi |
| Database | PostgreSQL 17.9 on the portfolio VPS: database `arena`, user `arena`. Single source of truth. The Google Sheet is retired; CSV export replaces it |
| API address | `https://arena.abdaalrana.com/v1` |
| Name | **Arena**. A multi-game app: games → leagues → seasons → matches. MLBB is game #1; Seven Sins is league #1 |
| Arena accounts | Username + password. The admin creates every account and hands over a temporary password that must be changed on first sign-in. Roles: `ADMIN`, `PLAYER`. One account per player; the admin is also a player (Abdaal) |
| Guests | Anyone with the app can view stats and history without signing in. Every write needs an account |
| Game accounts | Each person can link one account per game (MLBB first) through that game's connector. These are *game* accounts, separate from Arena accounts |
| Sync | Every phone reads from the API. Live updates over Server-Sent Events (SSE), with polling as fallback |
| Hero art | Priority: our own upload → cached official portrait (signed-in, setting on) → initials on the role colour |
| MLBB connector | Our own, inside the Spring API (section 11). No third-party API ever sees a player's Role ID, verification code or session token |
| Theme | Dark only. Night indigo with one gold accent (section 9) |
| Platforms | iOS and Android. Expo web is a nice-to-have, not a goal |
| Release | One release containing every milestone in section 14, distributed through EAS internal builds |

---

## 1.1 Multi-game design (applies to everything below)

**Words we use**

| Generic term (code, DB, API) | MLBB name in the UI | Meaning |
|---|---|---|
| game | Mobile Legends | A supported game, defined by a game definition + optional connector |
| user | account | An Arena login (username + password). Belongs to at most one person |
| person | player | A friend. Global across games and leagues. May or may not have a user account |
| game account | MLBB account | A person's linked account in one game (Role ID + Zone ID for MLBB) |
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

The app reads everything game-specific from this: labels, stepper range, default roles, account fields, and what "Fill from game" asks for. Screens never contain `if (game === "mlbb")`.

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

A `ConnectorRegistry` maps game id → bean. A connector is only registered when its feature flag is on (`CONNECTOR_MLBB=on`). The server maps `ExternalMatch` sides to Arena persons through their linked game accounts (`game_accounts.external_id`).

**App shape**
- A **league switcher** in the header: tap the league name and pick another league (each shows its game icon). The last used one is remembered. With only one league, it's just a label.
- Every tab (Play, Stats, History, Settings) works on the current league.
- **Settings › My game accounts** (signed in): one row per supported game. "Link" runs that game's connector flow; linked rows show the in-game name, rank and avatar, plus "Unlink".
- **Settings › Admin › Leagues** (admin): create a league (choose a game, name), and add people to it.
- Stats are per league and season. A person's page can later show all their leagues across games side by side.

**Adding game #2 later** = add `games/<id>.json`, seed its characters, optionally write a connector bean, then create a league for it. Nothing else changes.

---

## 2. Background: what exists today

1. **Google Sheet "MLBB History 1v1"**, which had two original tabs:
   - **MOH**: a different group (John, Rauf, Arsalan), season 42. Not part of this app; leave it out.
   - **Seven Sins**: our group (Abdaal, Rauf, Arsalan). Matches 1–43, plus a stats block.
2. We added the Season Log, Dashboard, Lists and Media tabs. Lists holds players, roles, 133 heroes with roles and the current season name.
3. **Three new matches** (44–46, Abdaal vs Rauf) were added from result screenshots. Julian (45) and Vale (46) are best guesses (Appendix A).
4. **Web app "Arena"** (single `index.html`). It went through these iterations, and every item below is a requirement for the new app:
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
   - **Close season** archives the season and starts a fresh one.
   - It opens fast: show cached data instantly, refresh in the background.

---

## 3. Domain rules

### 3.1 Accounts and permissions
- A **user** has a username (3–24 chars, `a-z 0-9 _ .`, stored lowercase, so unique case-insensitively), a password hash, a role (`ADMIN` or `PLAYER`), an optional link to one **person** (unique), a `must_change_password` flag and an optional `disabled_at`.
- **Bootstrap:** on first start, if no admin exists, the API creates one from `ADMIN_BOOTSTRAP_USERNAME` / `ADMIN_BOOTSTRAP_PASSWORD`, linked to the person named in `ADMIN_BOOTSTRAP_PERSON` (Abdaal; created if it doesn't exist yet, and the seed reuses it by name), with `must_change_password = true`. After that, these env vars are ignored and should be removed.
- **Creating accounts (admin only):** pick an existing person (or create one), choose a username, and the server generates a 12-character temporary password. It is **shown once** to the admin and never stored in plain text. The new user must change it at first sign-in.
- **Password reset (admin only):** same as creation: a new temporary password, `must_change_password = true`, and all of that user's sessions are revoked.
- **Disable (admin only):** sets `disabled_at` and revokes all sessions. The person and their matches stay.
- There is always at least one enabled admin; the API refuses to disable or demote the last one.

**Permission matrix** (G = guest, P = player, A = admin):

| Action | G | P | A |
|---|---|---|---|
| View leagues, stats, history, seasons, export CSV | ✓ | ✓ | ✓ |
| Spin the wheel | ✓ | ✓ | ✓ |
| Save a match | | ✓ (leagues they're a member of) | ✓ |
| Undo own match within 10 s | | ✓ | ✓ |
| Edit any match / delete any match from History | | | ✓ |
| Change own password, own player photo | | ✓ | ✓ |
| Link / unlink **own** game account | | ✓ | ✓ |
| Link / unlink **someone else's** game account | | | ✓ |
| See cached official hero portraits | | ✓ | ✓ |
| Players, roles, heroes, hero pictures, leagues, close season | | | ✓ |
| Create / reset / disable accounts, revoke sessions | | | ✓ |

### 3.2 Players
- A person has a name, an optional photo and, per league, an `active` flag. Removing a player from a league sets `active = false`; their past matches stay and still count in old seasons.
- "Playing tonight" on the Play screen is a temporary subset of active players. Everyone is selected by default; it's kept on the device only.
- Players have **no colour in the UI**. In charts only, each player gets a series colour by their order in the league's player list (section 9.3). It marks who's who and never means winning or losing.

### 3.3 Roles
- Default roles, in this order: Fighter, Tank, Assassin, Mage, Marksman, Support. Each has a colour and an icon (section 9.2).
- Roles are editable by the admin (add, remove, reorder, rename). Every active role is a slice on the wheel. Renaming a role also renames it on that league's past matches, so per-role stats keep adding up.
- A custom role gets a fallback colour from the extra palette, chosen by a stable hash of its name, and a generic icon.
- The **match role is the round's role** drawn by the wheel. It often differs from a hero's own primary role: Julian (Fighter) has been played in Mage and Assassin rounds, Lesley (Marksman) in an Assassin round, Edith (Tank) and Yi Sun-shin (Assassin) in Marksman rounds. Store both `match.role` and `character.primary_role`; never validate one against the other.

### 3.4 Heroes
- 133 heroes with a primary role (`seed/mlbb/heroes.csv`). Seeded on first run. The admin can add new heroes when MLBB releases them; the connector's daily sync also adds them.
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
- **Close season** (admin): requires typing `CLOSE` and a new season name different from the current one. It sets the current season's `ended_at`, creates the new season as current, and keeps players, roles, heroes and pictures. Old seasons stay viewable in Stats and History through a season picker. Nothing is deleted.
- Season names: letters, digits, spaces and `.'&-` only, 1–40 chars.

### 3.7 The draw (wheel)
- Inputs: the active roles and every unordered pair among tonight's players (3 players → 3 pairs).
- Each spin draws one role uniformly at random and one pair uniformly at random, independently, then randomises which player is on the left.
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
- **Best role** = highest win % among roles with at least 2 matches. Ties → more matches, then alphabetical.
- **Signature hero** = the player's most-picked hero (ties alphabetical).
- **Most picked heroes** = picks counted across both sides; wins = picks where that side won. Top 8 by picks, ties alphabetical.
- **Season race** = for each player, cumulative wins after match 0..N.
- **Most played role** = the role with the most matches (ties alphabetical). Matches without a role (imports) are skipped in every role stat; unknown heroes are skipped in every hero stat.

**Reference values** for the seeded season (46 matches). Recomputed from `seed/mlbb/matches.csv` on 2026-12-11; they match v1.

| Player | Played | W | L | Win % | Kills | Deaths | K/D | Current streak | Season best |
|---|---|---|---|---|---|---|---|---|---|
| Rauf | 29 | 21 | 8 | 72.4% | 54 | 26 | 2.08 | 0 | 11 |
| Arsalan | 32 | 14 | 18 | 43.8% | 38 | 53 | 0.72 | 3 | 7 |
| Abdaal | 31 | 11 | 20 | 35.5% | 39 | 52 | 0.75 | 2 | 4 |

Head to head: Rauf 11–3 Abdaal; Arsalan 9–8 Abdaal; Rauf 10–5 Arsalan. Most picked hero: Brody (7). Most played role: Marksman (16). Hot streak headline: Arsalan · 3W. Season best: Rauf · 11W.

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
                                                           │ /data/uploads (volume)        │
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
      auth/  users/  leagues/  matches/  seasons/  characters/  media/  events/  export/
      games/                   loads games/*.json
      connector/               GameConnector, registry, crypto, cache
      connector/mlbb/          the MLBB connector (section 11)
      seed/                    seed runner (profile "seed")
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
- `react-native-reanimated` + `react-native-gesture-handler` for the wheel, podium, rings and bars.
- `react-native-svg` for charts and icons, or `@shopify/react-native-skia` if wheel performance needs it (start with SVG + Reanimated).
- **`@gorhom/bottom-sheet`** for the hero picker, edit match, Fill from game, and the "Sign in to save" prompt.
- `expo-secure-store` for the refresh token. The access token stays in memory only.
- `expo-image` for pictures (caching, and sends the auth header for portrait requests), `expo-image-picker` + `expo-image-manipulator` for uploads (resize to 512px, JPEG 0.8).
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
- Images: Thumbnailator resizes to fit 512px; TwelveMonkeys adds WebP reading. Content is checked by magic bytes and a 40-megapixel cap before decoding; everything is stored as JPEG with a content-hashed name. Only `UPLOAD_DIR/people` and `UPLOAD_DIR/characters` are served.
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
| `PUBLIC_URL` | `https://arena.abdaalrana.com` |
| `UPLOAD_DIR` | `/data/uploads` (Docker volume) |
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
  token_hash   bytea not null unique,            -- SHA-256 of the opaque token; the token itself is never stored
  device_name  text,                             -- e.g. "Pixel 8", shown in Admin › Users › Sessions
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,             -- created_at + 90 days, sliding on rotation
  used_at      timestamptz,                      -- set when rotated; reuse of a used token revokes the family
  revoked_at   timestamptz
);
create index on refresh_tokens (user_id) where revoked_at is null;

create table game_accounts (                     -- a person's linked account in one game
  id                  bigserial primary key,
  person_id           bigint not null references people(id),
  game_id             text   not null references games(id),
  external_id         text   not null,           -- MLBB: "roleId:zoneId"
  display_name        text, rank text, avatar_url text,
  session_enc         bytea,                     -- AES-256-GCM: 12-byte IV || ciphertext || tag. Never sent to the app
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
  name        text not null,                     -- 'Seven Sins'
  created_at  timestamptz not null default now(),
  unique (game_id, name)
);

create table league_members (                    -- who plays in a league, and in what order
  league_id   bigint not null references leagues(id),
  person_id   bigint not null references people(id),
  sort_order  int    not null default 0,         -- list order; also chart series order
  active      boolean not null default true,
  primary key (league_id, person_id)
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
  image_path         text,                       -- our own upload; always wins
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
  person1_id         bigint not null references people(id),
  character1_id      bigint references characters(id),
  person2_id         bigint not null references people(id),
  character2_id      bigint references characters(id),
  winner_id          bigint not null references people(id),
  score1             int not null default 0 check (score1 >= 0),  -- MLBB: kills
  score2             int not null default 0 check (score2 >= 0),
  external_ref       text,                                     -- MLBB: BattleID
  source             text not null default 'manual' check (source in ('manual','import','seed','fill_from_game')),
  note               text,
  idempotency_key    uuid unique,                              -- from the Idempotency-Key header
  created_by_user_id bigint references users(id),              -- null for seed rows
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,                              -- admin delete from History (soft)
  check (person1_id <> person2_id),
  check (winner_id in (person1_id, person2_id)),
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
- "Player" in the UI = `people` + `league_members`; "account" = `users`; "hero" = `characters`; "kills" = `score1/score2`.
- The `arena` DB user owns only the `arena` database. It has no access to `portfolio_db`'s own database, and vice versa.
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

Base URL `https://arena.abdaalrana.com/v1`. JSON everywhere. League-scoped routes live under `/leagues/:leagueId/...` (written without the prefix below). Errors: `{ "error": { "code": "FORBIDDEN", "message": "..." } }`. Auth column: **G** public, **P** signed in, **A** admin.

### 6.1 Auth
| Method & path | Auth | Body → result |
|---|---|---|
| `POST /auth/login` | G | `{ username, password, deviceName }` → `{ accessToken, refreshToken, user }`. Access token: JWT, 15 min, claims `sub`, `role`, `personId`. Refresh token: 256-bit random, opaque |
| `POST /auth/refresh` | G | `{ refreshToken }` → a new pair. The old token is marked used. **Reusing a used token revokes the whole family** (likely theft) |
| `POST /auth/logout` | P | `{ refreshToken }` → revokes that family |
| `PUT /auth/password` | P | `{ currentPassword, newPassword }`. Min 10 chars, not equal to the username. Clears `must_change_password`, ends **every** sign-in and returns a fresh token pair (same shape as login) |
| `GET /me` | P | `{ id, username, role, person, mustChangePassword }` |

- While `must_change_password` is true, every endpoint except `/auth/*`, `GET /me` and the public reads returns `403 PASSWORD_CHANGE_REQUIRED`.
- Login answers `401 BAD_CREDENTIALS` for both an unknown user and a wrong password, in similar time (always run the hash check).
- Rate limits: login 5 failures per username per 15 min and 20 per IP per 15 min (`429`); writes 60/min per user.

### 6.2 Read (all **G** unless marked)
| Method & path | Returns |
|---|---|
| `GET /games` (global) | Supported games and their definitions, plus which connectors are enabled |
| `GET /leagues` (global) | All leagues with their game |
| `GET /people` (global) | People with photo and linked game-account profile fields (name, rank, avatar). Never sessions |
| `GET /bootstrap` | Everything for one league: `{ league, game, season, seasons, members, roles, characters, matches (current season), version }` |
| `GET /seasons` | All seasons, newest first |
| `GET /seasons/:id/matches` | Matches of a season (season picker in Stats and History) |
| `GET /events` | SSE stream for the league. Each event: `{ id, kind, payload, version }`. Supports `Last-Event-ID`. Comment heartbeat every 25 s. Sends `X-Accel-Buffering: no`. Kinds: `match.created` / `match.updated` (payload: the match), `match.deleted` / `match.undone` (`{ id, matchNo, seasonId }`), `lists.updated` (`{ list: "members" | "roles" }`), `season.closed`, and the global `league.created`, `characters.updated`, `media.updated`, which reach every league's listeners. A reconnect can repeat one event: dedupe by `id` |
| `GET /export/seasons/:seasonId.csv` | CSV of a season |
| `GET /uploads/...` | Our own uploads (player photos, hero pictures). Public static files with long cache headers and content-hashed names |
| `GET /portraits/:characterId` (global) | **P.** The cached official portrait. `404` if none is cached. Never served to guests |

`version` = the max `events_log.id`. The client sends `?since=<version>`, and the server answers `304` when nothing changed.

### 6.3 Write
| Method & path | Auth | Body / notes |
|---|---|---|
| `POST /matches` | P (member) / A | `{ role, person1Id, character1Id, person2Id, character2Id, winnerId, score1, score2, externalRef? }` + header `Idempotency-Key`. Current season only. Returns the match with `matchNo` |
| `DELETE /matches/:id/undo` | P or A, creator only, ≤ 10 s | Hard delete. `409 UNDO_TOO_LATE` past 10 s or if a later match exists |
| `PATCH /matches/:id` | A | Any match field (fix mistakes from History) |
| `DELETE /matches/:id` | A | Soft delete |
| `PUT /members` | A | `[{ personId?, name, sortOrder, active }]`. Replaces the league's player list (new names create people; missing ones → `active=false`) |
| `PUT /roles` | A | `[{ id?, name, sortOrder, active, color?, icon? }]`. Same pattern |
| `POST /characters`, `PATCH /characters/:id` (global) | A | `{ gameId, name, primaryRole }` |
| `POST /leagues` (global) | A | `{ gameId, name }` → creates the league with the game's default roles and "Season 1" |
| `POST /seasons/close` | A | `{ confirm: "CLOSE", newName }`. One transaction; `409` if the name exists |
| `POST /media/person/:id` (global) | P (own person) / A | multipart `file` (jpeg/png/webp, ≤ 5 MB, checked by content, not extension). Resized to 512px, stored, sets `photo_path` |
| `POST /media/character/:id` (global) | A | Same, for hero pictures |
| `DELETE /media/person/:id`, `DELETE /media/character/:id` | same as upload | Removes the picture |

### 6.4 Admin (global, **A**)
| Method & path | Does |
|---|---|
| `GET /admin/users` | Accounts with role, person, status, last sign-in, active sessions |
| `POST /admin/users` | `{ username, role, personId? or newPersonName? }` → `{ user, temporaryPassword }` (shown once) |
| `PATCH /admin/users/:id` | `{ role?, personId?, disabled? }`. Can't remove the last enabled admin |
| `POST /admin/users/:id/reset-password` | → `{ temporaryPassword }`, revokes all sessions |
| `DELETE /admin/users/:id/sessions` | Revokes all refresh-token families (sign out everywhere) |

### 6.5 Seeding and import (profile `seed`)
Run once on the VPS: `docker compose run --rm arena-api --spring.profiles.active=prod,seed`. Locally: `./mvnw spring-boot:run -Dspring-boot.run.profiles=local,seed`.

The seed runner is **idempotent**: it skips any step whose data already exists. It:
1. Creates game `mlbb` from `games/mlbb.json`.
2. Imports `seed/mlbb/heroes.csv` as characters.
3. Creates people Abdaal, Rauf, Arsalan.
4. Creates league "Seven Sins" with those three as members in that order, plus the default MLBB roles and "Season 1" as current.
5. Imports `seed/mlbb/matches.csv` with `match_no` from the file and `source = 'seed'`. The optional `battle_id` column becomes `external_ref` (filled for matches 44–46, Appendix A).

Import maps names to ids. A hero or player name that isn't found **fails the whole seed** (one transaction) with the row number.

The admin account is created by the bootstrap rule (section 3.1), not by the seed, so the seed can run before or after first start. Accounts for Rauf and Arsalan are created afterwards by the admin in the app.

---

## 7. Auth on the phone
- **Signed out (guest):** every tab works read-only. The header shows a small "Guest · Sign in" chip. Spin works. Tapping "Face-off" opens a bottom sheet: "Sign in to record matches" with the sign-in form inline.
- **Sign-in screen:** Arena "A" mark, username, password, "Sign in". No sign-up link; the copy says "Ask the admin for an account."
- **First sign-in:** goes straight to "Choose a new password" and can't be skipped.
- **Tokens:** the refresh token is kept in `expo-secure-store`; the access token in memory. On launch, the app refreshes silently. On a 401 it refreshes once and retries; if that fails, it drops to guest mode with a toast "Signed out. Sign in again."
- **Sign out:** Settings › Account › "Sign out". It calls `/auth/logout`, clears secure storage and keeps the cached read data.
- A queued offline save needs a valid session to sync. If the user was signed out meanwhile, the queue waits and History shows "Sign in to sync 1 match."

---

## 8. Screens and behaviour

Navigation: **bottom tabs**: Play, Stats, History, Settings. Icons: wheel, trophy, clock, sliders. The active tab is gold, with a small gold bar on top and a faint gold background. The top header is slim: logo mark "A", the app name "Arena" with the league name under it, the sync dot (green synced, grey syncing, red offline), and the account chip (initial avatar when signed in, "Sign in" when guest). The season appears as a gold badge on the Play screen.

### 8.1 Play: draw (must fit one phone screen, no scroll)
Top to bottom:
1. **Season strip** (one line): gold badge with the season name, "46 matches", "Leader ♛ Rauf 21–8".
2. **Tonight's players**: chips with a gold dot when selected, grey when not. Tapping toggles one. Disabled while spinning.
3. **Wheel**: size is `min(screenWidth − 32, screenHeight − header − tabbar − buttons − ~120)`, clamped 220–460.
   - Outer ring: one slice per active role, in role colours, with the role name in white along the slice. Gold outer rim, gold pointer at the top centre.
   - Inner disc: one slice per pair. Text is "Name" in white bold and "vs Name" smaller in muted grey. Alternating dark indigo fills with thin gold dividers.
   - Centre hub: a circular button with a gold ring. It says "Spin" when idle, "…" while spinning and the drawn role (in its colour) when done. Tapping it spins, or after a draw goes to the face-off.
   - Animation: pick the result first. The outer ring turns clockwise about 5 full turns plus the offset; the inner ring turns counter-clockwise about 6 turns. Duration 4 s, ease-out quart (`1-(1-t)^4`). Add a small random offset inside the target slice. Light haptic ticks as slices pass the pointer, slowing with the wheel. Honour Reduce Motion (jump straight to the result).
4. **Result line** (after the spin): role pill, then "Rauf vs Arsalan" big.
5. **Buttons**: before a spin, one full-width gold "Spin the wheel". After a spin, a small "Re-spin" plus a big gold "Face-off" (guests: opens the sign-in sheet).
6. **Latest results** (below the fold is fine): the last 5 matches with role pill, "A vs B", score and the winner in gold.

### 8.2 Play: face-off
- Title "Face-off", subtitle "Match 47 · Fighter round. Lock in both heroes, set kills, mark the winner." Step chips: 1 Draw · 2 Face-off · 3 Save.
- Three columns: **left plate | VS | right plate**.
  - Plate: avatar circle (photo or first letter), name in Barlow Condensed, season record under it ("21W 8L · 72.4%"), and the in-game name and rank when linked.
  - **Hero slot**: 4:5 card. Empty shows a dashed border and "＋ Choose hero". Set shows the hero picture (section 10 priority), or a big role icon on a role-tinted gradient, with the hero name over a dark gradient at the bottom.
  - Kills stepper: − value +, clamped to the game's score range (0–5).
  - "Mark winner" button. When chosen, the plate gets a gold outline and gold top bar, the button turns solid gold with "♛ Winner", and the other plate fades to 55%.
  - Centre column: a huge gold "VS", the round's role pill, and "Head to head 11 – 3".
- **Fill from game** (when the connector is on and either player is linked): opens a bottom sheet for the BattleID (paste or type), then fills both heroes, kills and the winner. The player still confirms the role and taps Save.
- **Sticky save bar** above the tab bar: status on the left, "Back" and gold "Save match". Save is enabled only when both heroes and a winner are set.
- After saving: success haptic, toast "Match 47 saved. Rauf wins.", an **Undo** link for 10 s (hard delete), then back to the draw screen.

### 8.3 Hero picker (bottom sheet)
- Header: "Lock in a hero for" + the player name, a "Random" button and a close button.
- Role tabs (horizontal scroll), each with its icon. The round's role is preselected and labelled "· this round". An "All" tab is last.
- A grid of tiles, about 3 per row on phones, 6–7 on tablets. Each tile is a 64px rounded square on the role gradient showing the hero picture or **initials** (first two letters, or the initials of a two-word name: "Yi Sun-shin" → "YS"), with a small role icon in the corner and the name below.
- The currently chosen hero has a gold border.
- Search field at the bottom: typing searches all heroes, ignoring the role tab.
- Tapping a tile locks it in and closes the sheet. If the other side has no hero yet, the sheet reopens for them after 250 ms.
- "Random" picks a random hero from the current tab.
- **No pick history, win rates or "go-to" heroes in the picker** (anti-counterpick).

### 8.4 Stats (visual first, minimal reading)
Season picker at the top (defaults to the current season). Sections, in order:
1. **Podium**: 2nd, 1st, 3rd. Avatars, names, "21W 8L · 72.4%". Block heights scale with wins (40 + 110 × wins/maxWins px), animating up over 1 s. The leader gets a gold block, a glowing avatar ring and a ♛.
2. **Headline numbers** (2×2 on phones): Matches and Total kills (counting up over 0.9 s); **Hot streak** ("Arsalan · 3W" large, "Best this season: Rauf · 11W" small underneath); Most played role.
3. **Player cards**: a **win-rate ring** (86px, 8px stroke in the player's series colour, animating to the value), the name with a series-colour dot, in-game name and rank when linked, record, K/D, best role, signature hero, current and best streak, and a form strip of the last 10 (gold = win, dark blue = loss, empty = no match).
4. **Season race**: a line chart of cumulative wins per match, one line per player in their series colour, 2.5px. Labels at the line ends ("Rauf 21") nudged apart to avoid overlap, light gridlines, a y-axis, and x ticks every 10 on wide screens. Lines draw in over 1.4 s. Press-and-drag shows a crosshair and tooltip: "After match N", that match's result and each player's total.
5. **Head to head**: one row per pair, with names and win counts at each end and a split bar (each side's share in its series colour, 2px gap) that animates in.
6. **Win rate by role**: a grid with roles as rows (role pill) and players as columns. Cells are gold with opacity 0.08 + 0.8 × winRate, dark text when above 55%. The cell shows "57%" with a small "(7)"; "no games" cells are dashed. Tap for a tooltip.
7. **Most picked heroes**: top 8, as a horizontal bar per hero (gold for wins, dark blue for losses, scaled to the max picks), with "7 picks" on the right.

All values in text stay white or muted; series colours appear only on marks (lines, rings, dots, bars). Tap any mark for a tooltip with exact numbers. Honour Reduce Motion.

### 8.5 History
- Season picker and a search box (player, hero or role).
- A list of cards, newest first. Each shows "#46", the role pill, "Abdaal (Xavier) 2–0 Rauf (Vale)" with the winner bold and gold with a ♛, and the time.
- **Admin only:** swipe or long-press for **Edit** (the face-off form, prefilled, in a bottom sheet) and **Delete** (confirm; soft delete).
- **Import from game** (connector on, signed in, own MLBB account linked): lists the user's recent matches, filtered to games where both sides are league members. Tick and import. Already-imported ones are greyed out. Imported matches have no role until someone sets it (admin edit).
- Pending offline saves show a "Not synced yet" badge.

### 8.6 Settings
Cards, in this order. Cards marked *admin* are only shown to the admin. Guests see only About and a Sign in card.
1. **Account**: username, linked player, "Change password", "Sign out".
2. **My game accounts**: one row per game with a connector. Link / linked card / Unlink (section 11, step 5).
3. **My photo**: tap to pick and upload your own player photo.
4. **Display**: "Show official hero portraits" (on by default for signed-in users, since we cache them; off hides them on this phone).
5. *Admin* **Users**: list of accounts, "Add account" (shows the temporary password once with a copy button), per user: reset password, change role, disable, sign out everywhere.
6. *Admin* **Players and roles**: chips with ×, an "Add" input for each, drag to reorder, and one "Save" (PUT both lists). Help text: "Removing someone keeps their old matches."
7. *Admin* **Season**: "Current season: Season 1". New name field (placeholder: next number, e.g. "Season 2"), "Type CLOSE to confirm", and a red outlined "Close season and start new one". Show progress and the result.
8. *Admin* **Leagues**: create a league (game, name) and add people.
9. *Admin* **Player photos** and **Hero pictures**: grids; tap to upload or replace, long-press to remove. "Sync heroes now" runs the connector hero sync.
10. **Data**: "Export season as CSV" (share sheet).
11. **About**: app version, server status, and credits: "Game data and assets © Moonton. Connector approach informed by ridwaanhall/rone-arena-api (BSD-3-Clause)."

---

## 9. Design system

### 9.1 Colour and type tokens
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

### 9.2 Roles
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

### 9.3 Chart series (player identity in charts only)
`#338CED` (blue), `#E76624` (orange), `#00A888` (aqua), then `#9887EF`, `#D28E05`, `#E24D8B`. Assigned by `league_members.sort_order`, never by rank, so a player keeps their colour all season.

### 9.4 Motion
Wheel 4 s ease-out; podium, bars and rings 1–1.2 s `cubic-bezier(.2,.8,.2,1)`; race lines 1.4 s draw-in; count-ups 0.9 s. All off under Reduce Motion.

---

## 10. Hero images

**Priority on every tile:** our own upload (`image_path`) → cached official portrait (`cached_image_path`, signed-in users with the Display setting on) → initials on the role gradient with the role icon.

- **Own uploads:** admin uploads per hero in Settings › Hero pictures. Public static files, shared to every phone.
- **Official portraits (decided: cached on our server):** the connector's hero sync (section 11, step 2) reads each hero's portrait URL, downloads it **once**, re-encodes it to 256px WebP and stores it under `UPLOAD_DIR/portraits/mlbb/<externalId>.webp`. It re-downloads only when the source URL changes. Portraits are served by `GET /portraits/:characterId`, which **requires sign-in**, so the artwork isn't on a public URL.
- `expo-image` caches portraits on the phone and falls back to initials on any error, so a missing file never breaks a tile.
- **Accepted risk:** these are Moonton's copyrighted images. Caching them is fine for a private friends app, but **before any public App Store / Play Store release**, turn the portrait sync off and delete the cache (`/portraits` returns 404), or get permission. Initials and own uploads keep the app complete without them.
- The app never depends on official art: with the connector off, everything works with uploads and initials.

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
- `MlbbHeroes`: `syncCharacters()` pages through the hero source and upserts characters (name, primary role, `external_id`, `remote_image_url`), then downloads changed portraits (section 10). Match names by normalised form (lowercase, strip spaces and punctuation: "Popol and Kupa", "Yi Sun-shin", "X.Borg", "Chang'e"). Log unmatched names; never delete ours. Runs daily at 04:00 UTC (`@Scheduled`) and on demand.
- `ConnectorCache` (Postgres): hero list 24 h, profile 1 h, recent matches 2 min, **match detail forever** (a finished match never changes).
- `SessionCrypto`: AES-256-GCM with `CONNECTOR_TOKEN_KEY`, a random 12-byte IV per encryption, stored as IV || ciphertext || tag. Decrypt only in memory for a call.

**Step 3: database.** Already in section 5: `game_accounts`, `characters.external_id / remote_image_url / cached_image_path`, `matches.external_ref / source`, `connector_cache`, `connector_debug`. MLBB stores `external_id` as `"roleId:zoneId"` and the BattleID in `external_ref`.

**Step 4: our API endpoints** (generic; `:gameId` = `mlbb`).
| Method & path | Auth | Does |
|---|---|---|
| `POST /accounts/:gameId/link/start` `{ personId, fields: { roleId, zoneId } }` | P (own person) / A | Calls `startLink`; the player gets a code in their in-game mail |
| `POST /accounts/:gameId/link/finish` `{ personId, fields, code }` | P (own person) / A | Calls `finishLink`, encrypts and stores the session, saves profile fields. Returns the profile only, **never the token** |
| `DELETE /accounts/:gameId/:personId` | P (own person) / A | Calls `unlink` and clears the session |
| `GET /leagues/:id/connector/match/:ref` | P (member) | `matchDetail` through a linked member's session (cache first). Returns `{ characters: [c1, c2], scores: [s1, s2], winnerSide, durationSec, playedAt }` mapped to the league's people. `404 NOT_LEAGUE_MATCH` if both sides aren't league members |
| `GET /leagues/:id/connector/recent/:personId` | P (own person) / A | `recentMatches`, each marked `alreadyImported` if its ref exists in this league |
| `POST /leagues/:id/connector/import` `{ personId, refs: [...] }` | P (own person) / A | Creates matches in the current season (`source='import'`). Skips duplicates (per-league unique index). Leaves `role` empty |
| `POST /games/:gameId/characters/sync` | A | Runs `syncCharacters()` now |

**Step 5: app features.**
1. **Settings › My game accounts › Mobile Legends:** "Link my MLBB account" → Role ID + Zone ID fields (hint: Profile in game, the numbers under your name) → "Send code" → "Enter the code from your in-game mail" → linked card with in-game name, rank and avatar → "Unlink". Copy: "Your login stays on our server only. Unlink any time."
2. **Face-off › Fill from game** (section 8.2).
3. **History › Import from game** (section 8.5).
4. **Official portraits** (section 10).
5. **Player cards in Stats:** in-game name and rank when linked.

**Step 6: security rules (must-haves).**
- Sessions are encrypted at rest, decrypted only in memory for a call, and **never** sent to the app, written to logs or returned by any endpoint.
- Redact `authorization`, `x-token`, `vc`, `roleId`, `password`, `refreshToken` and `Authorization` in all request logging (one logging filter for the whole API).
- Rate-limit `link/start` to 3 per person per 10 minutes, and `link/finish` to 5 tries per code.
- When a token expires or Moonton answers 401, set `status = needs_relink` and show "Needs re-linking" in Settings. Never retry silently in a loop.
- Feature flag `CONNECTOR_MLBB=on|off`. When off (or Moonton changes something), `GET /games` reports the connector as disabled, the app hides every connector button, and everything else works with manual entry.

**Step 7: terms.** This is unofficial use of Moonton's public web services. It can break without notice and may go against Moonton's terms. Linking is each player's own choice; keep it to the friends group.

**Acceptance for the connector.**
- [ ] A player can link, see their in-game name and rank, and unlink. The token never appears in the app, network responses or logs.
- [ ] Entering BattleID 495691682190375505 for match 45 fills Abdaal and Rauf's heroes and kills correctly. This settles the Julian question (Appendix A); fix the seed row if needed.
- [ ] Importing the same BattleID twice (even in different seasons) creates one match.
- [ ] With `CONNECTOR_MLBB=off`, the app shows no MLBB buttons and works normally.
- [ ] A burst of 20 requests never reaches Moonton faster than one per 1.5 s.
- [ ] A guest requesting `/portraits/:id` gets 401.

---

## 12. Sync, caching and offline
- On launch: render from the MMKV-persisted React Query cache immediately, refresh the session in the background, then call `GET /bootstrap?since=<version>`.
- Subscribe to `GET /events` (SSE, public). On an event, patch matches in the cache or invalidate `bootstrap`. Fall back to polling every 45 s if SSE drops; reconnect with backoff, resuming with `Last-Event-ID`.
- Refetch on app foreground.
- Don't refresh the face-off screen under the user while they're entering a match (apply incoming data after save or back).
- Offline save: queue the match with its idempotency key and retry when online (after refreshing the session). Show "Saved on this phone, will sync" and a pending badge in History.
- The sync dot in the header reflects the state.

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
3. **Reverse proxy:** first find what serves `abdaalrana.com/api` today (`sudo ss -tlpn | grep -E ':80|:443'`, then look at `/etc/nginx/sites-enabled/` or the Caddyfile). The proxy config isn't in either portfolio repo. Add a server block for `arena.abdaalrana.com` → `127.0.0.1:8081` with a Let's Encrypt certificate. For `/v1/leagues/*/events`, turn buffering off and raise the read timeout (Nginx: `proxy_buffering off; proxy_read_timeout 1h;`). Snippets for Nginx and Caddy go in `infra/proxy/`.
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

---

## 14. Milestones (do in order; ship only after all are done)

**Human tasks to start in parallel, early:** capture the Moonton endpoints (section 11, step 1), add the DNS record, and identify the VPS reverse proxy.

1. **Repo scaffold:** Maven Spring Boot app in `api/`, pnpm workspace with `apps/mobile` and `packages/shared`, `games/mlbb.json`, CI (`ci.yml`), `.env.example`, `infra/`.
2. **Shared stats:** pure TypeScript stats functions in `packages/shared` with unit tests that match section 3.8 exactly, including the "winner not derived from score" cases (matches 22, 30, 31) and both streaks.
3. **API foundation:** Flyway V1 schema, game-definition loader, auth (login, refresh rotation, logout, password change, bootstrap admin, must-change gate), admin user endpoints, read endpoints, seed profile, OpenAPI → generated client in `packages/shared`.
4. **API writes + live:** matches (numbering lock, idempotency, undo, soft delete), members, roles, characters, leagues, close season, media uploads, events log + SSE, CSV export, rate limits, error format, log redaction. Deploy to `arena.abdaalrana.com` (section 13) and run the seed.
5. **App shell:** Expo Router tabs, theme tokens, fonts, header (league switcher, sync dot, account chip), React Query + MMKV, the generated client with token refresh, sign-in, first-password change, guest mode.
6. **Play:** season strip, tonight chips, wheel with animation and haptics, result and buttons. One-screen check on 390×844 and 360×740.
7. **Face-off + picker + save:** plates, Gorhom bottom-sheet picker, steppers, winner, save, undo, offline queue, sign-in sheet for guests.
8. **History:** list, search, season picker, admin edit (bottom sheet) and delete, pending badges.
9. **Stats:** podium, headline numbers (both streaks), player cards, race chart with scrub, rivalries, role heat grid, hero bars, season picker.
10. **Settings:** account, my photo, display, and the admin cards (users, players and roles, season close, leagues, photos, hero pictures), CSV export, About.
11. **MLBB connector:** steps 2–7 of section 11 (step 1 should already be done): link, Fill from game, Import, hero sync, cached portraits, security rules, connector acceptance checks.
12. **Polish:** Reduce Motion, accessibility labels, empty states (new season with 0 matches, 1 player selected, guest with no data), small-screen pass, app icon and splash (gold "A" mark on #080B18, wordmark "Arena").
13. **Game #2 readiness check:** add a throwaway `games/test.json` with 5 characters and no connector, create a league for it, play a match end to end, then delete it. No screen may need code changes.
14. **Ship:** EAS internal builds for all three phones, accounts created for Rauf and Arsalan, the acceptance checklist below green.

### Acceptance checklist
- [ ] The seeded season shows Rauf 21–8, Arsalan 14–18, Abdaal 11–20, the head-to-head values, and Hot streak "Arsalan · 3W" / best "Rauf · 11W" (section 3.8).
- [ ] Spin to saved match takes under 30 seconds and needs no scrolling on the Play screen.
- [ ] A match saved on phone A appears on phone B within 2 seconds (SSE).
- [ ] No player name is ever coloured in the UI; the winner is gold with a ♛.
- [ ] The picker shows no pick history.
- [ ] Undo within 10 s frees the match number; an admin delete leaves a gap.
- [ ] Closing a season keeps the old one viewable and starts at Match 1.
- [ ] A new player or role added in Settings appears on the wheel, picker, stats and history without an app update.
- [ ] A second league (even of the same game) can be created and switched to; its data never mixes with Seven Sins.
- [ ] A guest can browse everything but can't write anything; every write endpoint returns 401 without a token and 403 for the wrong role.
- [ ] A new account must change its password before doing anything; a reused refresh token signs out that device.
- [ ] Passwords, tokens and MLBB codes never appear in logs.
- [ ] The portfolio site and API keep working unchanged after Arena is deployed.

---

## 15. Testing
- **`packages/shared`:** unit tests (Vitest) for every stat in section 3.8 using `seed/mlbb/matches.csv` and the reference table; they must match exactly.
- **API:** JUnit 5 + Spring Boot Test + **Testcontainers (postgres:17)** + MockMvc. Cover:
  - the permission matrix (guest / player / admin / wrong league) for every write endpoint
  - login rate limit, refresh rotation and reuse detection, the must-change-password gate, the last-admin guard
  - match numbering under concurrent saves (20 parallel saves → 1..20, no duplicates)
  - idempotency, undo (frees the number, `UNDO_TOO_LATE`), soft delete leaves a gap
  - season close in one transaction, list replace with soft-deactivate
  - image upload (content-type sniffing, size limit, resize)
  - SSE delivery, seed idempotency, and that responses and logs contain no secrets
  - connector: a fake upstream (MockWebServer or WireMock) for the 405-HTML back-off, the 1.5 s gate, `needs_relink` on 401, and encryption round-trip
- **App:** component tests (Jest + React Native Testing Library) for the picker rules (no history shown, auto-open of the other side), face-off save enablement, and guest gating. One **Maestro** end-to-end flow: sign in → spin → face-off → pick heroes → kills → winner → save → appears in History and Stats.

---

## 16. Quality bar and accessibility
- The Play screen fits without scrolling on a 390×844 phone with the tab bar showing (also test 360×740 Android).
- Every touch target is at least 44px. Body text contrast is at least 4.5:1.
- Identity is never by colour alone: chart legends plus labels at the line ends; the winner has both gold and a ♛.
- Screen-reader labels on the wheel hub, steppers, tiles and charts (charts get a text summary).
- Respect Reduce Motion everywhere.

---

## 17. Ideas parked for later
- Fair draw (weight the least-played pairs this season).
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
| DNS A record `arena` → VPS, then `sudo certbot --nginx -d arena.abdaalrana.com` | Before the app ships | Abdaal, then certbot |
| Set `ADMIN_BOOTSTRAP_PASSWORD` in the VPS .env, restart, sign in, change it, remove the bootstrap lines | Before first sign-in | Abdaal |
| Nightly backup of the `arena` database and `arena_uploads` volume (section 13 step 6) | Before real use | Not set up yet |
| Apple developer account for TestFlight, or Android-only internal builds at first | Milestone 14 | Abdaal |

---

## Appendix A: Seeded season (`seed/mlbb/matches.csv`)
"Season 1", 46 matches. Columns: `match_no,role,player1,hero1,player2,hero2,winner,p1_kills,p2_kills,battle_id` (`battle_id` added in v2, empty except 44–46). Kills are each side's kills; the winner is recorded, not derived (see matches 22, 30 and 31). Matches 44–46 were read from result screenshots: Moskov, Clint, Minsitthar and Xavier are confident; **Julian (45) and Vale (46) are best guesses**. BattleIDs to store as `external_ref`: 44 = 495043812143576675, 45 = 495691682190375505, 46 = 496228020526431626.

## Appendix B: Heroes (`seed/mlbb/heroes.csv`)
133 heroes with their primary role, from a 2026 hero list (MLBB S42). Columns: `name,role`. Official spellings ("Chang'e", "X.Borg", "Popol and Kupa", "Yi Sun-shin"). New heroes arrive through the connector's daily sync or the admin.
