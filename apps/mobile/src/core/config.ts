/**
 * Where the API lives. Set EXPO_PUBLIC_API_URL per EAS build profile (PLAN.md 13); defaults to
 * production. Local dev: EXPO_PUBLIC_API_URL=http://localhost:8080 pnpm start
 */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? 'https://arena.abdaalrana.com';
