import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./schema";

/** Every DTO the API returns or accepts, generated from packages/shared/openapi.json. */
export type ApiSchemas = components["schemas"];
export type ArenaClient = Client<paths>;

export interface ArenaClientOptions {
  /** Origin only, e.g. "https://arena.abdaalrana.com". Paths already start with /v1. */
  baseUrl: string;
  /** Current access token, or null for guests. Read on every request. */
  getAccessToken: () => string | null;
  /** Override fetch (tests). */
  fetch?: typeof globalThis.fetch;
}

/**
 * Typed client for the Arena API. Adds the bearer token when there is one; guests call the public
 * reads without it. Refreshing on 401 belongs to the app's session layer (milestone 5).
 */
export function createArenaClient(options: ArenaClientOptions): ArenaClient {
  const client = createClient<paths>({
    baseUrl: options.baseUrl.replace(/\/+$/, ""),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  client.use({
    onRequest({ request }) {
      const token = options.getAccessToken();
      if (!token) return undefined;
      request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });
  return client;
}
