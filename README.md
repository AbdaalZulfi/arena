# Arena

Friends league tracker. MLBB first, league "Seven Sins". The full brief is [PLAN.md](PLAN.md).

## Layout

| Path | What |
|---|---|
| `api/` | Spring Boot 3.5 API, Java 21, Maven wrapper |
| `apps/mobile/` | Expo app (Expo Router, TypeScript) |
| `packages/shared/` | TypeScript stats maths, types, generated API client |
| `games/` | Game definitions (one JSON per game), embedded in the API jar |
| `seed/` | Seed data (heroes, Season 1 matches), embedded in the API jar |
| `infra/` | VPS compose file, env template, reverse-proxy snippets |

## Requirements

- JDK 21+ (the build targets 21)
- Node **22.13+** or 24 (React Native 0.88 requires it)
- pnpm via `npx pnpm@12.29.0` (or install pnpm globally); version pinned in `package.json`

## Commands

```sh
# API
cd api && ./mvnw verify            # build + tests
cd api && ./mvnw spring-boot:run   # http://localhost:8080/actuator/health

# JS workspace (from the repo root)
pnpm install
pnpm -r typecheck
pnpm -r test

# Mobile
cd apps/mobile && pnpm start       # Expo dev server

# API image (build context is the repo root)
docker build -f api/Dockerfile -t arena-api .
```

## Branches

Work on `dev`. Merging into `main` will be the production deploy once `deploy-api.yml` exists (milestone 4).
