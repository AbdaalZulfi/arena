import { describe, expect, it } from "vitest";

import { openEventStream, SseParser, type XhrLike } from "../src";

describe("SseParser", () => {
  it("reads blocks split across any chunk sizes and skips comments", () => {
    const got: { id: string | null; event: string | null; data: string }[] = [];
    const p = new SseParser((e) => got.push(e));
    const text = ': connected\n\nid: 7\nevent: match.created\ndata: {"id":7}\n\n: hb\n\nid: 8\r\ndata: a\r\ndata: b\r\n\r\n';
    for (const ch of text) p.feed(ch); // one character at a time
    expect(got).toEqual([
      { id: "7", event: "match.created", data: '{"id":7}' },
      { id: "8", event: null, data: "a\nb" },
    ]);
  });
});

/** A fake XMLHttpRequest the test drives by hand. */
class FakeXhr implements XhrLike {
  static all: FakeXhr[] = [];
  readyState = 0;
  status = 0;
  responseText = "";
  headers: Record<string, string> = {};
  onreadystatechange: (() => void) | null = null;
  onprogress: (() => void) | null = null;
  onerror: (() => void) | null = null;
  aborted = false;
  constructor() {
    FakeXhr.all.push(this);
  }
  open() {}
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send() {}
  abort() {
    this.aborted = true;
  }
  respond(status = 200) {
    this.status = status;
    this.readyState = 2;
    this.onreadystatechange?.();
  }
  push(text: string) {
    this.readyState = 3;
    this.responseText += text;
    this.onprogress?.();
  }
  end() {
    this.readyState = 4;
    this.onreadystatechange?.();
  }
}

function harness() {
  FakeXhr.all = [];
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const events: number[] = [];
  let opens = 0;
  let downs = 0;
  const resumes: boolean[] = [];
  const stream = openEventStream({
    url: "https://arena.test/api/v1/leagues/1/events",
    onEvent: (e) => events.push(e.id),
    onOpen: (resumed) => {
      opens += 1;
      resumes.push(resumed);
    },
    onDown: () => {
      downs += 1;
    },
    createXhr: () => new FakeXhr(),
    setTimer: (fn, ms) => {
      const t = { fn, ms, live: true };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { live: boolean }).live = false;
    },
    recycleMs: 600_000,
    silenceMs: 60_000,
  });
  const fire = (ms: number) => {
    const t = timers.find((x) => x.live && x.ms === ms);
    if (!t) throw new Error(`no timer for ${ms} ms`);
    t.live = false;
    t.fn();
  };
  return { stream, events, opens: () => opens, downs: () => downs, resumes, timers, fire };
}

const block = (id: number) => `id: ${id}\nevent: match.created\ndata: {"id":${id},"kind":"match.created","payload":{}}\n\n`;

describe("openEventStream", () => {
  it("delivers events and reports each open", () => {
    const h = harness();
    const x = FakeXhr.all[0]!;
    expect(x.headers.Accept).toBe("text/event-stream");
    x.respond();
    expect(h.opens()).toBe(1);
    x.push(": connected\n\n" + block(1));
    x.push(block(2).slice(0, 10));
    x.push(block(2).slice(10));
    expect(h.events).toEqual([1, 2]);
  });

  it("reconnects after a drop with Last-Event-ID, backing off", () => {
    const h = harness();
    const first = FakeXhr.all[0]!;
    first.respond();
    first.push(block(41));
    first.end();
    expect(FakeXhr.all).toHaveLength(1);
    h.fire(1000);
    const second = FakeXhr.all[1]!;
    expect(second.headers["Last-Event-ID"]).toBe("41");
    second.onerror?.(); // fails before opening
    h.fire(2000); // backed off
    const third = FakeXhr.all[2]!;
    third.respond();
    third.push(block(42));
    expect(h.events).toEqual([41, 42]);
    expect(h.opens()).toBe(2);
    // The first open is fresh; the reconnect carries on from event 41, so nothing needs refetching.
    expect(h.resumes).toEqual([false, true]);
    // Each loss was reported once: the drop, and the attempt that failed.
    expect(h.downs()).toBe(2);
  });

  it("replaces a connection that went silent, and says it was down meanwhile", () => {
    const h = harness();
    const first = FakeXhr.all[0]!;
    first.respond();
    first.push(block(9));
    expect(h.downs()).toBe(0);
    // No heartbeat, no event: the connection is dead though nothing said so.
    h.fire(60_000);
    expect(h.downs()).toBe(1);
    expect(first.aborted).toBe(true);
    const second = FakeXhr.all[1]!;
    expect(second.headers["Last-Event-ID"]).toBe("9");
    second.respond();
    second.push(": hb\n\n"); // a heartbeat alone keeps it up
    expect(h.opens()).toBe(2);
    expect(h.downs()).toBe(1);
    expect(h.timers.filter((t) => t.live && t.ms === 60_000)).toHaveLength(1);
  });

  it("recycles the request so the text never piles up, and close stops everything", () => {
    const h = harness();
    const first = FakeXhr.all[0]!;
    first.respond();
    first.push(block(5));
    h.fire(600_000);
    expect(first.aborted).toBe(true);
    expect(h.downs()).toBe(0); // a planned swap isn't a loss
    const second = FakeXhr.all[1]!;
    expect(second.headers["Last-Event-ID"]).toBe("5");
    h.stream.close();
    expect(second.aborted).toBe(true);
    second.push(block(6)); // after close: ignored
    expect(h.events).toEqual([5]);
    expect(h.timers.every((t) => !t.live)).toBe(true);
  });
});
