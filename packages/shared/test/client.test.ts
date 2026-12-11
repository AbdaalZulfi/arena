import { describe, expect, it } from "vitest";
import { createArenaClient } from "../src";

function recordingFetch() {
  const seen: Request[] = [];
  const fetch = async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
    seen.push(input instanceof Request ? input : new Request(input, init));
    return new Response(JSON.stringify({ id: 1, name: "Rauf", username: "rauf", role: "PLAYER", mustChangePassword: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { seen, fetch: fetch as typeof globalThis.fetch };
}

describe("createArenaClient", () => {
  it("calls the API under the origin and sends the bearer token", async () => {
    const { seen, fetch } = recordingFetch();
    const client = createArenaClient({ baseUrl: "https://arena.test/", getAccessToken: () => "abc", fetch });

    const { data } = await client.GET("/v1/me");

    expect(seen[0]?.url).toBe("https://arena.test/v1/me");
    expect(seen[0]?.headers.get("Authorization")).toBe("Bearer abc");
    expect(data?.username).toBe("rauf");
  });

  it("sends no Authorization header for guests", async () => {
    const { seen, fetch } = recordingFetch();
    const client = createArenaClient({ baseUrl: "https://arena.test", getAccessToken: () => null, fetch });

    await client.GET("/v1/mlbb/leagues/{leagueId}/bootstrap", { params: { path: { leagueId: 1 }, query: { since: 5 } } });

    expect(seen[0]?.url).toBe("https://arena.test/v1/mlbb/leagues/1/bootstrap?since=5");
    expect(seen[0]?.headers.has("Authorization")).toBe(false);
  });
});
