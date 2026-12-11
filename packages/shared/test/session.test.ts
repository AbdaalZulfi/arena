import { describe, expect, it } from "vitest";
import { createArenaSession, SessionError, type Me, type SessionStore } from "../src";

/** A tiny fake of the Arena auth API: one user, rotating refresh tokens, short-lived access tokens. */
function fakeServer() {
  const me: Me = { id: 7, name: "Rauf", username: "rauf", role: "PLAYER", mustChangePassword: false };
  let n = 0;
  let validAccess = new Set<string>();
  let validRefresh = new Set<string>();
  let down = false;
  const calls: string[] = [];
  const issue = (user: Me) => {
    n += 1;
    const access = `a${n}`;
    const refresh = `r${n}`;
    validAccess.add(access);
    validRefresh.add(refresh);
    return { accessToken: access, accessTokenExpiresAt: "2026-12-11T00:15:00Z", refreshToken: refresh, user };
  };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const fetch = async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(input, init);
    const path = new URL(req.url).pathname;
    calls.push(`${req.method} ${path}`);
    if (down) throw new TypeError("Network request failed");
    const body = req.method === "GET" ? null : ((await req.json()) as Record<string, string>);
    const bearer = req.headers.get("Authorization")?.replace("Bearer ", "");
    switch (`${req.method} ${path}`) {
      case "POST /v1/auth/login":
        return body!.password === "right-password" ? json(200, issue(me)) : json(401, { error: { code: "BAD_CREDENTIALS", message: "Wrong username or password." } });
      case "POST /v1/auth/refresh":
        if (!validRefresh.delete(body!.refreshToken!)) return json(401, { error: { code: "INVALID_REFRESH", message: "Sign in again." } });
        return json(200, issue(me));
      case "PUT /v1/auth/password":
        if (!bearer || !validAccess.has(bearer)) return json(401, { error: { code: "UNAUTHORIZED", message: "" } });
        return json(200, issue({ ...me, mustChangePassword: false }));
      case "POST /v1/auth/logout":
        validRefresh.delete(body!.refreshToken!);
        return new Response(null, { status: 204 });
      case "GET /v1/me":
        return bearer && validAccess.has(bearer) ? json(200, me) : json(401, { error: { code: "UNAUTHORIZED", message: "" } });
      default:
        return json(404, { error: { code: "NOT_FOUND", message: "" } });
    }
  };
  return {
    fetch: fetch as typeof globalThis.fetch,
    calls,
    expireAccessTokens: () => (validAccess = new Set()),
    revokeRefreshTokens: () => (validRefresh = new Set()),
    setDown: (value: boolean) => (down = value),
  };
}

function memoryStore(initial: { refreshToken: string; me: Me | null } | null = null) {
  let value = initial;
  const store: SessionStore = {
    load: async () => value,
    save: async (v) => {
      value = v;
    },
    clear: async () => {
      value = null;
    },
  };
  return { store, peek: () => value };
}

const setup = (initial: { refreshToken: string; me: Me | null } | null = null) => {
  const server = fakeServer();
  const mem = memoryStore(initial);
  const session = createArenaSession({ baseUrl: "https://arena.test", store: mem.store, fetch: server.fetch, deviceName: "Test phone" });
  return { server, mem, session };
};

describe("createArenaSession", () => {
  it("signs in, stores the refresh token and sends the access token", async () => {
    const { session, mem } = setup();
    const me = await session.signIn("rauf", "right-password");
    expect(me.name).toBe("Rauf");
    expect(session.getState()).toEqual({ status: "signedIn", me });
    expect(mem.peek()?.refreshToken).toBe("r1");
    const { data } = await session.client.GET("/v1/me");
    expect(data?.username).toBe("rauf");
  });

  it("reports a wrong password as a SessionError with the API code", async () => {
    const { session } = setup();
    await expect(session.signIn("rauf", "nope")).rejects.toMatchObject({ code: "BAD_CREDENTIALS", status: 401 });
    await expect(session.signIn("rauf", "nope")).rejects.toBeInstanceOf(SessionError);
    expect(session.getState().status).toBe("guest");
  });

  it("refreshes once on a 401 and retries the request", async () => {
    const { session, server } = setup();
    await session.signIn("rauf", "right-password");
    server.expireAccessTokens();
    const [a, b] = await Promise.all([session.client.GET("/v1/me"), session.client.GET("/v1/me")]);
    expect(a.data?.username).toBe("rauf");
    expect(b.data?.username).toBe("rauf");
    expect(server.calls.filter((c) => c === "POST /v1/auth/refresh")).toHaveLength(1);
  });

  it("drops to guest when the refresh token is rejected", async () => {
    const { session, server, mem } = setup();
    await session.signIn("rauf", "right-password");
    server.expireAccessTokens();
    server.revokeRefreshTokens();
    const { response } = await session.client.GET("/v1/me");
    expect(response.status).toBe(401);
    expect(session.getState().status).toBe("guest");
    expect(mem.peek()).toBeNull();
  });

  it("restores a stored sign-in at launch", async () => {
    const first = setup();
    await first.session.signIn("rauf", "right-password");
    const saved = first.mem.peek();
    // A new app launch against the same server.
    const store = memoryStore(saved);
    const session = createArenaSession({ baseUrl: "https://arena.test", store: store.store, fetch: first.server.fetch });
    expect((await session.restore()).status).toBe("signedIn");
  });

  it("stays signed in offline when the server can't be reached, and recovers later", async () => {
    const first = setup();
    await first.session.signIn("rauf", "right-password");
    first.server.setDown(true);
    const store = memoryStore(first.mem.peek());
    const session = createArenaSession({ baseUrl: "https://arena.test", store: store.store, fetch: first.server.fetch });
    const state = await session.restore();
    expect(state.status).toBe("offline");
    expect(store.peek()).not.toBeNull(); // the sign-in is kept

    first.server.setDown(false);
    const { data } = await session.client.GET("/v1/me");
    expect(data?.username).toBe("rauf");
    expect(session.getState().status).toBe("signedIn");
  });

  it("changes the password and keeps the new tokens", async () => {
    const { session, mem } = setup();
    await session.signIn("rauf", "right-password");
    const me = await session.changePassword("right-password", "a-brand-new-password");
    expect(me.mustChangePassword).toBe(false);
    expect(mem.peek()?.refreshToken).toBe("r2");
  });

  it("keeps an edited name and tells listeners; does nothing for guests", async () => {
    const { session, mem } = setup();
    await session.updateMe({ id: 1, name: "Ghost", username: "x", role: "PLAYER", mustChangePassword: false });
    expect(session.getState().status).toBe("guest");
    const me = await session.signIn("rauf", "right-password");
    const seen: string[] = [];
    session.subscribe((st) => seen.push(st.status === "guest" ? "guest" : (st.me?.name ?? "")));
    await session.updateMe({ ...me, name: "Night Owl" });
    expect(session.getState()).toEqual({ status: "signedIn", me: { ...me, name: "Night Owl" } });
    expect(mem.peek()?.me?.name).toBe("Night Owl");
    expect(mem.peek()?.refreshToken).toBe("r1");
    expect(seen).toEqual(["Night Owl"]);
  });

  it("signs out: forgets the sign-in and tells the server", async () => {
    const { session, server, mem } = setup();
    await session.signIn("rauf", "right-password");
    const seen: string[] = [];
    session.subscribe((s) => seen.push(s.status));
    await session.signOut();
    expect(session.getState().status).toBe("guest");
    expect(mem.peek()).toBeNull();
    expect(server.calls).toContain("POST /v1/auth/logout");
    expect(seen).toEqual(["guest"]);
  });
});
