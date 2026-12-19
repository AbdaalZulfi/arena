/**
 * Live league updates (PLAN.md 6.2): a small Server-Sent Events client over XMLHttpRequest, so the
 * same code runs in the browser and in React Native (which has no EventSource). Pure JavaScript, no
 * native module: it ships to installed apps as an over-the-air update.
 *
 * The API sends `id: <n>`, `event: <kind>`, `data: {json}` blocks and `: hb` comments every 25 s.
 * The client resumes with Last-Event-ID after a drop, so nothing is missed; it backs off from 1 s to
 * 30 s between tries, and starts a fresh request every 10 minutes so the growing response text never
 * piles up. A reconnect can repeat one event: callers dedupe by id.
 */

export interface LeagueEvent {
  id: number;
  kind: string;
  payload: unknown;
}

/** Turns stream text into events. Feed it chunks as they arrive, in any sizes. */
export class SseParser {
  private buffer = "";
  private eventId: string | null = null;
  private eventName: string | null = null;
  private data: string[] = [];

  constructor(private readonly emit: (e: { id: string | null; event: string | null; data: string }) => void) {}

  feed(chunk: string): void {
    this.buffer += chunk;
    let nl: number;
    while ((nl = this.buffer.search(/\r\n|\r|\n/)) >= 0) {
      // A lone \r at the very end may be half of \r\n still on its way: wait for the next chunk.
      if (this.buffer[nl] === "\r" && nl === this.buffer.length - 1) break;
      const line = this.buffer.slice(0, nl);
      const sep = this.buffer[nl] === "\r" && this.buffer[nl + 1] === "\n" ? 2 : 1;
      this.buffer = this.buffer.slice(nl + sep);
      this.line(line);
    }
  }

  private line(line: string): void {
    if (line === "") {
      if (this.data.length > 0) this.emit({ id: this.eventId, event: this.eventName, data: this.data.join("\n") });
      this.eventName = null;
      this.data = [];
      return;
    }
    if (line.startsWith(":")) return; // comment / heartbeat
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") this.data.push(value);
    else if (field === "event") this.eventName = value;
    else if (field === "id") this.eventId = value;
  }
}

/** The bits of XMLHttpRequest the client uses (lets tests pass a fake). */
export interface XhrLike {
  readyState: number;
  status: number;
  responseText: string;
  onreadystatechange: (() => void) | null;
  onprogress?: (() => void) | null;
  onerror: (() => void) | null;
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  send(): void;
  abort(): void;
}

export interface EventStreamOptions {
  /** Full URL of GET /v1/leagues/:id/events. */
  url: string;
  onEvent: (event: LeagueEvent) => void;
  /**
   * After each successful (re)connect. resumed: it carried on from the last event it saw (Last-Event-ID),
   * so the server replays anything missed and nothing needs refetching; false for a fresh stream.
   */
  onOpen?: (resumed: boolean) => void;
  /**
   * The connection was lost (it ended, failed, or went silent); a reconnect follows by itself. Until the
   * next onOpen nothing arrives, so whoever depends on the stream can look things up the slow way meanwhile.
   */
  onDown?: () => void;
  createXhr?: () => XhrLike;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Fresh request after this long (default 10 minutes). */
  recycleMs?: number;
  /**
   * Nothing at all for this long (default 60 s) and the connection is taken for dead, and replaced. The
   * server sends a heartbeat every 25 s, so a healthy stream is never this quiet; a phone that changed
   * networks can hold a dead connection open without ever being told.
   */
  silenceMs?: number;
}

export interface EventStream {
  close(): void;
}

export function openEventStream(options: EventStreamOptions): EventStream {
  const createXhr =
    options.createXhr ?? (() => new (globalThis as unknown as { XMLHttpRequest: new () => XhrLike }).XMLHttpRequest());
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const recycleMs = options.recycleMs ?? 10 * 60 * 1000;
  const silenceMs = options.silenceMs ?? 60_000;

  let closed = false;
  let lastId: string | null = null;
  let xhr: XhrLike | null = null;
  let retry: unknown = null;
  let recycle: unknown = null;
  let quiet: unknown = null;
  let backoff = 1000;

  const parser = () =>
    new SseParser(({ id, data }) => {
      if (id) lastId = id;
      try {
        const body = JSON.parse(data) as { id?: number; kind?: string; payload?: unknown };
        if (typeof body.id === "number" && typeof body.kind === "string") {
          options.onEvent({ id: body.id, kind: body.kind, payload: body.payload });
        }
      } catch {
        // Not ours; ignore.
      }
    });

  const schedule = () => {
    if (closed || retry !== null) return;
    retry = setTimer(() => {
      retry = null;
      connect();
    }, backoff);
    backoff = Math.min(backoff * 2, 30_000);
  };

  const stop = () => {
    if (recycle !== null) clearTimer(recycle);
    recycle = null;
    if (quiet !== null) clearTimer(quiet);
    quiet = null;
    const old = xhr;
    xhr = null;
    if (old) {
      old.onreadystatechange = null;
      old.onprogress = null;
      old.onerror = null;
      old.abort();
    }
  };

  function connect(): void {
    if (closed) return;
    stop();
    const req = createXhr();
    xhr = req;
    const p = parser();
    const resumed = lastId !== null;
    let seen = 0;
    let opened = false;
    /** Lost: say so, and try again (after the backoff, or at once when it had only gone silent). */
    const lost = (now: boolean) => {
      if (xhr !== req) return;
      stop();
      options.onDown?.();
      if (now) connect();
      else schedule();
    };
    const listen = () => {
      if (quiet !== null) clearTimer(quiet);
      quiet = setTimer(() => {
        quiet = null;
        lost(true);
      }, silenceMs);
    };
    const pump = () => {
      if (xhr !== req) return;
      if (!opened && req.readyState >= 2 && req.status === 200) {
        opened = true;
        backoff = 1000;
        options.onOpen?.(resumed);
      }
      const text = req.responseText ?? "";
      if (text.length > seen) {
        p.feed(text.slice(seen));
        seen = text.length;
        listen();
      }
    };
    req.onprogress = pump;
    req.onreadystatechange = () => {
      pump();
      // The stream ended (server restart, network drop, or an error status): try again.
      if (req.readyState === 4) lost(false);
    };
    req.onerror = () => lost(false);
    req.open("GET", options.url);
    req.setRequestHeader("Accept", "text/event-stream");
    if (lastId) req.setRequestHeader("Last-Event-ID", lastId);
    req.send();
    listen();
    recycle = setTimer(() => {
      recycle = null;
      if (xhr === req) connect();
    }, recycleMs);
  }

  connect();
  return {
    close() {
      closed = true;
      if (retry !== null) clearTimer(retry);
      retry = null;
      stop();
    },
  };
}
