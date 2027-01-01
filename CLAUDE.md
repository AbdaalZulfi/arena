# Arena: agent guide

- **PLAN.md is the source of truth.** Build milestones in the order of section 14. When code and plan disagree, stop and ask rather than silently diverging; update PLAN.md when a decision changes.
- Commands and layout: see README.md.
- Work on `dev`. `main` is production: a push to it deploys the API and the web app. It is protected (since 2026-12-11): changes reach it only by a pull request from `dev` with both CI jobs green, admins included; no direct pushes, no force-pushes.

## Hard rules from the plan
- The winner is stored, never derived from kills (matches 22, 30, 31 prove it).
- No player colours in the UI; only the winner is amber (with a ♛).
- The hero picker never shows a player's pick history or win rates. Since 2026-12-28 your own hand can be ranked by each hero's league-wide 1v1 win rate (the game's ranked rate when the league has none); never per player, never about the other player's hand.
- All timestamps are `timestamptz` / `Instant`, UTC. Never `LocalDateTime`.
- Secrets only from env. Never log passwords, JWTs, refresh tokens, MLBB codes or session tokens.
- Shared core + one module per game (PLAN.md 1.1). Core code (auth, users, leagues, seasons, events, app shell) never imports a game module; MLBB lives in its own module, and a new game gets its own module instead of bending MLBB's 1v1 model.
- A user is the player; the login is optional. One game account per user per game. Player photos are the only upload (re-encoded on the server; initials otherwise); hero portraits come from the sync.

## API (api/)
- Spring Boot 4.2.x (not 3.5: Boot 4 starters, Jackson 3, test annotations in `org.springframework.boot.<module>.test.autoconfigure`), Java 21, records for DTOs with Bean Validation, Lombok only on JPA entities.
- Flyway migrations in `src/main/resources/db/migration`, `ddl-auto=validate`. Never edit a migration that has shipped; add a new one.
- DTO fields are required in the OpenAPI spec unless annotated `@ApiNullable` (`common/ApiNullable`). Annotate every field that can be null.
- After changing an endpoint or DTO: `./mvnw verify` rewrites `packages/shared/openapi.json`, then run `pnpm --filter @arena/shared gen:api` and commit both files (CI checks they are current).
- Every write records an event with `EventLog.record(...)` inside its transaction; SSE listeners get it after commit. Admin-only endpoints use `@PreAuthorize("hasRole('ADMIN')")`; league writes by players go through `LeagueAccess.requireWriter`.
- Use the injected `Clock`, never `Instant.now()`, for anything time-sensitive (undo window, rate limits); tests move it with `MutableClock`.
- Integration tests extend `support/IntegrationTest` (Testcontainers Postgres; Docker must be running) and create their own uniquely named users; write tests use `newLeague()` for a fresh league so they don't affect Seven Sins.

## Mobile (apps/mobile/)
- Expo SDK 58, Expo Router. Use `npx expo install <pkg>` so versions match the SDK.
- `@gorhom/bottom-sheet` for every bottom sheet.
- Design: the approved "Scorecard" canvas (link in PLAN.md 8) and the semantic tokens in PLAN.md 9.1, in `src/theme/tokens.ts`. Icons from `lucide-react-native` only, except the role marks (`roleIcon` in `src/ui/roleIcons.ts`, traced from the role die; owner 2027-01-01); secondary actions are icon-only buttons with accessibility labels; Pulp Display only (`assets/fonts`, licensed by the owner; `fonts` in tokens.ts), except the words on a power card, which are Figtree (`fonts.card`, owner 2026-12-31).
