# Phase 1: Monthly seasons, title fights, retired titles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seasons end on calendar months in the league's time zone; tournaments alternate a new title and a title fight; titles that make no sense are retired; the Events tab says what's next.

**Architecture:** A core `SeasonCalendar` replaces the game's `seasonCycle` for season ends. `TitleDraw` gets the turn (fight or new) and the held titles ordered by how long they've waited. `titles.retired_at` plus a `retired` column in the seed CSV keep retired titles out of the draw. One small endpoint tells the app the next tournament's kind.

**Tech Stack:** Spring Boot 4.2, Java 21, Flyway, JdbcClient; Expo app (TypeScript).

**Spec:** `docs/superpowers/specs/2026-12-17-title-power-cards-design.md`, sections 1–3.

## Global Constraints

- Timestamps `Instant`/`timestamptz`, the injected `Clock`; never `LocalDateTime` for stored times (a `ZonedDateTime` only to compute the month boundary).
- League zone: `arena.seasons.zone: ${LEAGUE_ZONE:${REMINDERS_ZONE:Asia/Riyadh}}`.
- A season ends at local midnight starting the 1st; a season must last at least 15 days, else it runs to the following month's end.
- Never retire or rename a title that is held or has been played for (Maniac Monarch stays).
- New Flyway migration only (V19); never edit shipped ones.
- After DTO/endpoint changes: `./mvnw verify` rewrites `packages/shared/openapi.json`; regenerate `src/api/schema.ts`; commit both.
- Copy: one line, sentence case ("Next up: a title fight", "Next up: a new title").

## Review Focus

- A season that starts on the last day of a month, or in February: it must never be shorter than 15 days (unit cases 28 Feb 2027, 20 Feb 2028 leap year).
- A league whose only holder left the league (inactive): no title fight is possible, so the turn must fall back to a new title, not fail.
- Every title played for: the "new title" turn must fall back to any title nobody holds (existing behaviour), never to a retired one.
- The live Season 2 end: moved to 2027-01-31T21:00:00Z exactly once, and only that row.
- A cancelled tournament must not count as the "last" one when deciding the turn.

---

### Task 1: Monthly seasons

**Files:**
- Create: `api/src/main/java/com/abdaalrana/arena/leagues/SeasonCalendar.java`
- Modify: `api/src/main/java/com/abdaalrana/arena/leagues/LeagueAdminService.java` (`gameSeasonEnd` → `seasonEnd(Instant from)` using `SeasonCalendar`), `SeasonEnds.java:70`
- Modify: `api/src/main/java/com/abdaalrana/arena/games/GameDefinition.java` (drop `seasonCycle` and `SeasonCycle`), `games/mlbb.json` (drop `seasonCycle`)
- Modify: `api/src/main/resources/application.yml` (`arena.seasons.zone`)
- Create: `api/src/main/resources/db/migration/V19__monthly_seasons_and_retired_titles.sql` (shared with Task 3)
- Test: `api/src/test/java/com/abdaalrana/arena/leagues/SeasonCalendarTest.java`; replace `SeasonEndsIntegrationTest.theCycleNeverMakesATinySeason`

**Interfaces:**
- Produces: `SeasonCalendar.endAfter(Instant from, ZoneId zone): Instant` (static, pure); `LeagueAdminService.seasonEnd(Instant from): Instant`.

- [ ] **Step 1: Write the failing test** `SeasonCalendarTest.endsOnTheFirstOfAMonthAndNeverInUnderFifteenDays` with zone `Asia/Riyadh`:
  - from `2026-12-17T13:51:00Z` → `2027-01-31T21:00:00Z` (Season 2: less than 15 days to 1 Jan)
  - from `2027-01-31T21:00:00Z` → `2027-02-28T21:00:00Z`
  - from `2027-02-10T00:00:00Z` → `2027-02-28T21:00:00Z`
  - from `2027-02-20T00:00:00Z` → `2027-03-31T21:00:00Z`
  - from `2028-02-20T00:00:00Z` → `2028-03-31T21:00:00Z`, from `2028-02-10T00:00:00Z` → `2028-02-29T21:00:00Z`
  - from `2027-12-20T00:00:00Z` → `2028-01-31T21:00:00Z`
- [ ] **Step 2: Run** `./mvnw -q -o test -Dtest=SeasonCalendarTest` → FAIL (class missing).
- [ ] **Step 3: Implement** `endAfter`: the next local midnight on a 1st after `from`; if less than 15 days away, the 1st after that.
- [ ] **Step 4: Wire it**: `arena.seasons.zone` bound (a `@Value` or a small `@ConfigurationProperties("arena.seasons")` record with `ZoneId zone`); `create league` and `SeasonEnds.check` use `seasonEnd(now)`; remove `SeasonCycle` and the JSON key; replace the cycle test with a call to the calendar.
- [ ] **Step 5: Migration** V19 part 1: `update seasons set ends_at = '2027-01-31 21:00:00+00' where is_current and ends_at = '2027-01-31 08:00:00+00';`
- [ ] **Step 6: Run** `./mvnw -q -o test -Dtest='SeasonCalendarTest,SeasonEndsIntegrationTest'` → PASS.
- [ ] **Step 7: Commit** "Seasons end on calendar months in the league's time zone".

### Task 2: Title fights take turns with new titles

**Files:**
- Modify: `api/src/main/java/com/abdaalrana/arena/tournaments/TitleDraw.java`, `TournamentService.java` (`announceAs`, around line 140)
- Test: `api/src/test/java/com/abdaalrana/arena/tournaments/TitleDrawTest.java` (existing or new), `TournamentsIntegrationTest` (new test)

**Interfaces:**
- Produces: `TitleDraw.draw(List<Long> pool, List<Long> heldLongestWaitingFirst, Set<Long> playedFor, boolean fightTurn): Long`; `TournamentService.fightTurn(Long leagueId): boolean` (package-private, also used by Task 4); `TournamentService.heldByWait(Long leagueId): List<Long>`.

- [ ] **Step 1: Failing unit tests** in `TitleDrawTest`:
  - `aFightTurnBringsBackTheTitleThatWaitedLongest`: pool [1..5], held [3, 2] (3 waited longest), fightTurn true → 3.
  - `aNewTurnPicksATitleNeverPlayedFor`: held [3], played {1,3}, fightTurn false → one of {2,4,5}.
  - `noHolderMeansANewTitleEvenOnAFightTurn`: held [], fightTurn true → never played one.
  - `everythingPlayedFallsBackToOneNobodyHolds`: played all, held [2] → not 2.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**: remove `COMEBACK_CHANCE`; fight turn and held non-empty → first of held; else the existing fresh → free → any fallback.
- [ ] **Step 4: Service**: `fightTurn` = the league's latest non-cancelled tournament has `defender_user_id is null`, or there is none. `heldByWait` = titles held now by active members, ordered by the later of the hold's `since` and the title's latest non-cancelled tournament `created_at`, oldest first, then title id. `announceAs` passes the pool without retired titles (Task 3), `heldByWait`, `playedFor`, `fightTurn`.
- [ ] **Step 5: Failing integration test** `TournamentsIntegrationTest.newTitlesAndTitleFightsTakeTurns`: in a fresh league, announce, start and finish a tournament (champion c); the next announced has `defenderUserId == c` and the same title; finish it; the next has no defender and a different title.
- [ ] **Step 6: Run** `./mvnw -q -o test -Dtest='TitleDrawTest,TournamentsIntegrationTest,TournamentFormatsIntegrationTest'` → PASS (fix any test that relied on the 1-in-3 dice by asserting the turn instead).
- [ ] **Step 7: Commit** "Title fights take turns with new titles".

### Task 3: Retired titles

**Files:**
- Modify: V19 (part 2), `Title.java` (`retiredAt`), `TitlePoolSync.java`, `seed/mlbb/titles.csv` (header `name,retired`), `TournamentService` pool query.
- Test: `api/src/test/java/com/abdaalrana/arena/tournaments/TitlePoolSyncTest.java` (or integration).

**Interfaces:**
- Consumes: Task 2's `draw` (pool param).
- Produces: `titles.retired_at timestamptz null`; `TitlePoolSync.readSeed(String): List<SeedTitle>` with `record SeedTitle(String name, boolean retired)`.

- [ ] **Step 1: V19 part 2**: `alter table titles add column retired_at timestamptz;`
- [ ] **Step 2: Failing test** `retiringNeverTouchesATitleThatWasPlayedForOrIsHeld`: seed marks A (unplayed) and B (played for) retired → A gets `retired_at`, B doesn't; a title marked not retired that was retired gets `retired_at = null` (brought back).
- [ ] **Step 3: Implement**: CSV reader accepts `name` or `name,retired` headers (`retired` = `yes`); sync sets/clears `retired_at` accordingly, skipping titles in `title_holds` or `tournaments`. Announce pool: `retired_at is null`.
- [ ] **Step 4: Mark 50 titles retired** in `seed/mlbb/titles.csv` (`,yes`): Keeper of the Lord Pit; Immortal of Moniyan; The Buff Thief; Lord Slayer; Turtle Tamer; The Tower Breaker; The Base Raider; The Last Hit; The Elite Seal; Champion of the Arena; The Executioner; The Unkillable; King of Kill Steals; Monster of the Mid; Blade of Dawn; Fist of the Jungle; The Battle Spell Belt; The Purify Prize; Sprint Sovereign; The Execute Edict; The Inspire Insignia; Flameshot Royalty; Endless Battle Crown; The Blade of Despair; The Immortality Shard; The Blood Wings Badge; The Brawl Belt; Classic Champion; Ranked Royalty; The Draft Pick Diadem; The Custom Room Cup; The Lobby Legend; The Monster Kill; Double Kill Duke; Triple Kill Throne; Jungle Emperor; The Sacred Turtle; Sunfall Sovereign; The Ember Crown; The Storm Crown; The Thunder Belt; The Iron Lotus; The Jade Dragon; The Crimson Banner; The Obsidian Throne; The Golden Turtle; The Wolf King; The Phoenix Feather; The Serpent Crown; Warlord of the Watchtower. (Card titles stay: Flicker Lord, Aegis Bearer, Arrival Ace, Revitalize Regent, Holy Crystal Diadem, The Winter Crown, The Spin Doctor, The Vengeance Vow; The Lion's Mane stays.)
- [ ] **Step 5: Test** that a draw never returns a retired title (integration: retire all but two in a test league's game is not possible, so unit-level: pool passed without retired ids; assert via `TournamentService` query in an integration test that the announced title's `retired_at` is null).
- [ ] **Step 6: Run** the tournament tests → PASS. **Commit** "Retire titles that make no sense; card titles stay".

### Task 4: What's next, in the app

**Files:**
- Modify: `TournamentController.java`, `TournamentDtos.java` (`record NextTournamentDto(String kind)`, kind `fight` or `new`), `TournamentService.java` (`next(Long leagueId)`)
- Modify: `apps/mobile/src/core/tournaments/api.ts` (hook), `EventsScreen.tsx` and `EventsWide.tsx` (one muted line)
- Test: `TournamentsIntegrationTest.theNextKindIsAFightAfterANewTitle`

**Interfaces:**
- Consumes: Task 2's `fightTurn`, `heldByWait`.
- Produces: `GET /v1/leagues/{leagueId}/tournaments/next` → `NextTournamentDto { kind: "fight" | "new" }` (public like the list).

- [ ] **Step 1: Failing integration test**: fresh league with no holder → `new`; after a tournament with a champion (active) → `fight`.
- [ ] **Step 2: Implement** `kind = fightTurn && !heldByWait.isEmpty() ? "fight" : "new"`; endpoint; `./mvnw verify` (rewrites openapi.json); `npx --no-install openapi-typescript openapi.json -o src/api/schema.ts` in `packages/shared`.
- [ ] **Step 3: App**: when no tournament is open, the Events tab shows "Next up: a title fight" or "Next up: a new title" (muted, one line) where the next tournament would appear; refetch on `tournament.*` events.
- [ ] **Step 4: Checks**: app `tsc --noEmit` (strict), CI-style `pnpm -r typecheck` and `-r test`, `expo export --platform web`. **Commit** "Events: say whether the next tournament is a title fight".

### Task 5: Plan, verify, ship

- [ ] **Step 1: PLAN.md**: 3.6 (calendar months, league zone, Season 2's end), 3.9 (turns replace the 1-in-3 draw; retired titles), 8.7 (next-up line).
- [ ] **Step 2: Full** `./mvnw -q verify` → exit 0; local API rebuilt with V19; check Season 2's end and an announce locally.
- [ ] **Step 3: Ship** (owner: "each phase when ready"): back up the live database, PR dev → main, merge when green, verify V19 applied, Season 2 `ends_at = 2027-01-31 21:00Z`, 50 titles retired, Maniac Monarch not retired.
