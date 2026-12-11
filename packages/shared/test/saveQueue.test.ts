import { describe, expect, it } from "vitest";
import { createSaveQueue, type PendingSave, type SendOutcome } from "../src";

function memory() {
  let items: PendingSave<{ n: number }>[] = [];
  return { load: () => items, save: (next: PendingSave<{ n: number }>[]) => (items = next) };
}

const item = (key: string, n: number) => ({ key, leagueId: 1, body: { n } });

describe("createSaveQueue", () => {
  it("keeps saves in order and drops them once the server has them", async () => {
    const queue = createSaveQueue(memory());
    queue.add(item("a", 1));
    queue.add(item("b", 2));
    const sent: string[] = [];
    const result = await queue.flush(async (p) => {
      sent.push(p.key);
      return { kind: "saved" };
    });
    expect(sent).toEqual(["a", "b"]);
    expect(result).toEqual({ saved: 2, left: 0 });
  });

  it("stops at the first offline attempt and keeps the rest", async () => {
    const queue = createSaveQueue(memory());
    queue.add(item("a", 1));
    queue.add(item("b", 2));
    const outcomes: SendOutcome[] = [{ kind: "saved" }, { kind: "offline" }];
    const result = await queue.flush(async () => outcomes.shift()!);
    expect(result).toEqual({ saved: 1, left: 1 });
    expect(queue.list().map((p) => p.key)).toEqual(["b"]);
  });

  it("marks a rejected save, skips it next time, and carries on with the others", async () => {
    const queue = createSaveQueue(memory());
    queue.add(item("bad", 1));
    queue.add(item("good", 2));
    await queue.flush(async (p) =>
      p.key === "bad" ? { kind: "rejected", code: "NOT_A_LEAGUE_PLAYER", message: "Both players must be active." } : { kind: "saved" });
    expect(queue.list()).toHaveLength(1);
    expect(queue.list()[0]?.error?.code).toBe("NOT_A_LEAGUE_PLAYER");

    const sent: string[] = [];
    await queue.flush(async (p) => {
      sent.push(p.key);
      return { kind: "saved" };
    });
    expect(sent).toEqual([]); // the rejected one waits for the user
    queue.remove("bad");
    expect(queue.list()).toEqual([]);
  });

  it("adding the same key twice keeps one entry (a retried tap)", () => {
    const queue = createSaveQueue(memory());
    queue.add(item("a", 1));
    queue.add(item("a", 1));
    expect(queue.list()).toHaveLength(1);
  });

  it("runs one flush at a time and notifies listeners", async () => {
    const queue = createSaveQueue(memory());
    let notified = 0;
    queue.subscribe(() => notified++);
    queue.add(item("a", 1));
    let calls = 0;
    const send = async (): Promise<SendOutcome> => {
      calls++;
      await new Promise((r) => setTimeout(r, 5));
      return { kind: "saved" };
    };
    await Promise.all([queue.flush(send), queue.flush(send)]);
    expect(calls).toBe(1);
    expect(notified).toBe(2); // add + removal
  });
});
