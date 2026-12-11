# Arena

Friends league tracker. MLBB first, league "Seven Sins". The full brief is [PLAN.md](PLAN.md).

## Layout

| Path | What |
|---|---|
| `api/` | Spring Boot 4.2 API, Java 21, Maven wrapper |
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
# API (tests need Docker running: they start Postgres with Testcontainers)
cd api && ./mvnw verify            # build + tests; also rewrites packages/shared/openapi.json

# Run locally against a local Postgres database "arena" (see infra/.env.example for all variables)
cd api && JWT_SECRET=$(openssl rand -base64 32) SPRING_DATASOURCE_USERNAME=... SPRING_DATASOURCE_PASSWORD=... \
  ADMIN_BOOTSTRAP_USERNAME=abdaal ADMIN_BOOTSTRAP_PASSWORD=... ADMIN_BOOTSTRAP_PERSON=Abdaal \
  ./mvnw spring-boot:run -Dspring-boot.run.profiles=local,seed

# Regenerate the TypeScript API types after changing endpoints or DTOs
pnpm --filter @arena/shared gen:api

# JS workspace (from the repo root)
pnpm install
pnpm -r typecheck
pnpm -r test

# Mobile
cd apps/mobile && pnpm start       # Expo dev server (phones need a dev build: MMKV is a native module)
pnpm mobile:web                    # browser preview on http://localhost:8081

# API image (build context is the repo root)
docker build -f api/Dockerfile -t arena-api .
```

## Browser preview against a local API

The Expo web build is for development only. Point it at a local API in `apps/mobile/.env.local` (git-ignored):

```sh
EXPO_PUBLIC_API_URL=http://localhost:18090
```

Run the API image locally with `CORS_ORIGINS=http://localhost:8081` (CORS is off unless set; phones never need it), the `prod,seed` profiles and local-only `ADMIN_BOOTSTRAP_*` values, then `pnpm mobile:web`.

Node: React Native 0.88 wants Node 22.13+ (24 recommended). If Corepack is broken, run pnpm as `npx pnpm@12.29.0`; `npx expo install` needs a `pnpm` command on the PATH.

## Branches

Work on `dev`. Merging into `main` will be the production deploy once `deploy-api.yml` exists (milestone 4).
