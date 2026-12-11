import createClient, { type Client, type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

export type Me = components["schemas"]["Me"];
type TokenResponse = components["schemas"]["TokenResponse"];

/**
 * Where the session survives app restarts. The app backs this with expo-secure-store on phones
 * (PLAN.md 7). Only the refresh token is secret; the access token never leaves memory.
 */
export interface SessionStore {
  load(): Promise<{ refreshToken: string; me: Me | null } | null>;
  save(value: { refreshToken: string; me: Me }): Promise<void>;
  clear(): Promise<void>;
}

/**
 * guest: not signed in. signedIn: we hold a working access token. offline: a stored sign-in we
 * couldn't refresh because the server was unreachable; the app keeps treating the user as signed
 * in and retries later.
 */
export type SessionState =
  | { status: "guest" }
  | { status: "signedIn"; me: Me }
  | { status: "offline"; me: Me | null };

export class SessionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface ArenaSessionOptions {
  /** Origin only, e.g. "https://arena.abdaalrana.com". */
  baseUrl: string;
  store: SessionStore;
  /** Shown in Admin › Users › sessions, e.g. "Pixel 8". */
  deviceName?: string;
  fetch?: typeof globalThis.fetch;
}

export interface ArenaSession {
  /** Typed API client: adds the access token and refreshes once on a 401. */
  readonly client: Client<paths>;
  getState(): SessionState;
  subscribe(listener: (state: SessionState) => void): () => void;
  /** Call once at launch: turns a stored sign-in into a live one. */
  restore(): Promise<SessionState>;
  signIn(username: string, password: string): Promise<Me>;
  changePassword(currentPassword: string, newPassword: string): Promise<Me>;
  /** After the user edits their own details (their name): keep the new copy and tell listeners. */
  updateMe(me: Me): Promise<void>;
  signOut(): Promise<void>;
  /**
   * A current access token (refreshing first if needed), for requests the typed client can't make,
   * such as an image view loading a signed-in-only portrait. Null when signed out or offline.
   */
  accessToken(): Promise<string | null>;
}

const AUTH_PATH = "/v1/auth/";

export function createArenaSession(options: ArenaSessionOptions): ArenaSession {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  let state: SessionState = { status: "guest" };
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let refreshing: Promise<boolean> | null = null;
  const listeners = new Set<(s: SessionState) => void>();
  const retryCopies = new Map<string, Request>();

  const setState = (next: SessionState): void => {
    state = next;
    listeners.forEach((l) => l(next));
  };

  const accept = async (tokens: TokenResponse): Promise<Me> => {
    accessToken = tokens.accessToken;
    refreshToken = tokens.refreshToken;
    await options.store.save({ refreshToken: tokens.refreshToken, me: tokens.user });
    setState({ status: "signedIn", me: tokens.user });
    return tokens.user;
  };

  const dropSession = async (): Promise<void> => {
    accessToken = null;
    refreshToken = null;
    await options.store.clear();
    setState({ status: "guest" });
  };

  const postJson = async (path: string, body: unknown, bearer?: string): Promise<Response> =>
    doFetch(new Request(baseUrl + path, {
      method: path === "/v1/auth/password" ? "PUT" : "POST",
      headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify(body),
    }));

  const errorOf = async (res: Response): Promise<SessionError> => {
    try {
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      return new SessionError(body.error?.code ?? "HTTP_" + res.status, body.error?.message ?? res.statusText, res.status);
    } catch {
      return new SessionError("HTTP_" + res.status, res.statusText, res.status);
    }
  };

  /**
   * One refresh at a time: parallel 401s wait for the same attempt. true = new tokens. A rejected
   * refresh token ends the session; a network failure keeps it (offline) for a later try.
   */
  const refresh = (): Promise<boolean> => {
    if (refreshing) return refreshing;
    const token = refreshToken;
    if (!token) return Promise.resolve(false);
    refreshing = (async () => {
      try {
        const res = await postJson("/v1/auth/refresh", { refreshToken: token });
        if (res.ok) {
          await accept((await res.json()) as TokenResponse);
          return true;
        }
        if (res.status === 401) await dropSession();
        return false;
      } catch {
        accessToken = null;
        const me = state.status === "guest" ? null : state.me;
        setState({ status: "offline", me });
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  };

  const auth: Middleware = {
    async onRequest({ request, id, schemaPath }) {
      if (schemaPath.startsWith(AUTH_PATH)) return undefined;
      if (!accessToken && refreshToken) await refresh(); // e.g. back online after a failed restore
      if (!accessToken) return undefined;
      request.headers.set("Authorization", `Bearer ${accessToken}`);
      retryCopies.set(id, request.clone());
      return request;
    },
    async onResponse({ response, id }) {
      const copy = retryCopies.get(id);
      retryCopies.delete(id);
      if (response.status !== 401 || !copy) return undefined;
      if (!(await refresh()) || !accessToken) return undefined;
      copy.headers.set("Authorization", `Bearer ${accessToken}`);
      return doFetch(copy);
    },
    onError({ id }) {
      retryCopies.delete(id);
      return undefined;
    },
  };

  const client = createClient<paths>({ baseUrl, fetch: doFetch });
  client.use(auth);

  return {
    client,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async restore() {
      const saved = await options.store.load();
      if (!saved) {
        setState({ status: "guest" });
        return state;
      }
      refreshToken = saved.refreshToken;
      setState({ status: "offline", me: saved.me });
      await refresh();
      return state;
    },
    async signIn(username, password) {
      const res = await postJson("/v1/auth/login", { username, password, deviceName: options.deviceName });
      if (!res.ok) throw await errorOf(res);
      return accept((await res.json()) as TokenResponse);
    },
    async accessToken() {
      if (!accessToken && refreshToken) await refresh();
      return accessToken;
    },
    async changePassword(currentPassword, newPassword) {
      if (!accessToken && !(await refresh())) throw new SessionError("SIGNED_OUT", "Sign in again.", 401);
      const res = await postJson("/v1/auth/password", { currentPassword, newPassword, deviceName: options.deviceName },
        accessToken ?? undefined);
      if (!res.ok) throw await errorOf(res);
      return accept((await res.json()) as TokenResponse);
    },
    async updateMe(me) {
      if (state.status === "guest" || !refreshToken) return;
      await options.store.save({ refreshToken, me });
      setState(state.status === "offline" ? { status: "offline", me } : { status: "signedIn", me });
    },
    async signOut() {
      const token = refreshToken;
      const bearer = accessToken;
      await dropSession();
      if (token && bearer) {
        try {
          await postJson("/v1/auth/logout", { refreshToken: token }, bearer);
        } catch {
          // Offline: the server-side session expires on its own; this phone has forgotten it.
        }
      }
    },
  };
}
