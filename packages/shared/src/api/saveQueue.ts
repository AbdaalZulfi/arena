/**
 * Offline match saves (PLAN.md 12): a save that can't reach the server waits on the phone with its
 * Idempotency-Key and is retried later. Because the key is reused, a retry after a save that did
 * reach the server can never create a second match.
 */

export interface PendingSave<B = unknown> {
  /** The Idempotency-Key, a UUID made once per match. */
  key: string;
  leagueId: number;
  body: B;
  queuedAt: string;
  /** Set when the server rejected it (e.g. a player left the league); it then waits for the user. */
  error?: { code: string; message: string };
}

/** What the sender says happened to one attempt. */
export type SendOutcome =
  | { kind: "saved" }
  | { kind: "offline" } // no connection or server unreachable: keep and retry later
  | { kind: "signedOut" } // needs a sign-in first: keep
  | { kind: "rejected"; code: string; message: string }; // the server said no: keep, marked, don't retry

export interface QueueStorage<B> {
  load(): PendingSave<B>[];
  save(items: PendingSave<B>[]): void;
}

export interface SaveQueue<B> {
  list(): PendingSave<B>[];
  add(item: Omit<PendingSave<B>, "queuedAt" | "error">, now?: Date): void;
  remove(key: string): void;
  /**
   * Sends waiting saves oldest first, one at a time. Stops at the first "offline" or "signedOut"
   * (nothing else would get through either). Rejected ones stay, marked, and are skipped.
   */
  flush(send: (item: PendingSave<B>) => Promise<SendOutcome>): Promise<{ saved: number; left: number }>;
  subscribe(listener: () => void): () => void;
}

export function createSaveQueue<B>(storage: QueueStorage<B>): SaveQueue<B> {
  const listeners = new Set<() => void>();
  let flushing: Promise<{ saved: number; left: number }> | null = null;

  const write = (items: PendingSave<B>[]): void => {
    storage.save(items);
    listeners.forEach((l) => l());
  };

  return {
    list: () => storage.load(),
    add(item, now = new Date()) {
      const items = storage.load().filter((p) => p.key !== item.key);
      write([...items, { ...item, queuedAt: now.toISOString() }]);
    },
    remove(key) {
      write(storage.load().filter((p) => p.key !== key));
    },
    flush(send) {
      if (flushing) return flushing;
      flushing = (async () => {
        let saved = 0;
        try {
          for (const item of storage.load()) {
            if (item.error) continue;
            const outcome = await send(item);
            if (outcome.kind === "saved") {
              saved++;
              write(storage.load().filter((p) => p.key !== item.key));
            } else if (outcome.kind === "rejected") {
              write(storage.load().map((p) =>
                p.key === item.key ? { ...p, error: { code: outcome.code, message: outcome.message } } : p));
            } else {
              break;
            }
          }
        } finally {
          flushing = null;
        }
        return { saved, left: storage.load().length };
      })();
      return flushing;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
