/**
 * Where the API lives: under /api on the app's own domain (PLAN.md 13), so the web app calls it
 * same-origin. Set EXPO_PUBLIC_API_URL to override (local dev: EXPO_PUBLIC_API_URL=http://localhost:8080).
 */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? 'https://arena.abdaalrana.com/api';

/** Where the web app lives: invite links point here (PLAN.md 7). */
export const WEB_URL: string = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://arena.abdaalrana.com';
