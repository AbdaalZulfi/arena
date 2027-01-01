import { useEffect, useState, useSyncExternalStore } from 'react';

import type { FaceArt } from '@/src/core/dice/marks';
import { fetchPictures } from '@/src/core/dice/pictures';
import { readySounds } from '@/src/core/dice/sounds';

/** One showing of the dice: what they are to add up to (null: three fair dice) and what to do when OK is pressed. */
export interface DiceAsk {
  id: number; title: string; lives: number | null; onDone: () => void;
  /** A try-out of the Blender die (Settings, the admin's): the last table's dice, as that die, thrown as often as wanted. Nothing is at stake. */
  model?: boolean;
  /** The Lucky Lives dice modelled in Blender, in their tray (tray.ts), in place of the neon ones. A try-out from Settings until the owner has seen them on his phone. */
  tray?: boolean;
}
/**
 * A table of dice lying under a page that is see-through over it (the Play tab, owner 2026-12-31): what each
 * of the three dice can show while they wait. The third die hangs in front of the other two.
 */
export interface DiceTable {
  /** For each die, the faces it can show: one or more; fewer than six are repeated round the die. */
  dice: [FaceArt[], FaceArt[], FaceArt[]];
  /** How far right of the screen's middle the table's middle is to sit, in points (a side panel takes the left). */
  shiftX?: number;
}
/** One roll on that table: what each die ends on, and what to do as it happens. */
export interface TableRoll {
  id: number;
  shows: [FaceArt, FaceArt, FaceArt];
  /** The dice in the order they light: the front one first, then the other two from left to right as they landed. */
  onThrown?: (order: number[]) => void;
  /** Every die has lit. */
  onLanded: () => void;
  /** A moment later: time for the page's buttons. */
  onOver?: () => void;
}
interface HostState { ask: DiceAsk | null; warm: boolean; table: DiceTable | null; roll: TableRoll | null; failed: boolean; ready: boolean }

/**
 * The dice live in one place over the whole app (DiceHost, in the root layout) and are got ready ahead of
 * being shown, the way a game loads on its loading screen: `warmDice` has the pictures fetched, the sounds
 * made and the scene built and drawn once out of sight; `showDice` then only has to reveal it. They are
 * let go a while after their last use, so they hold no memory while nobody is rolling. A table (`layTable`)
 * keeps them: they are the page then.
 */
const KEEP_MS = 90_000;
// Once a page has had its table (the Play tab, where the app opens), the dice are part of the app and stay.
let homed = false;
// The last table a page laid: what a try-out of the Blender die carries.
let lastTable: DiceTable | null = null;
export const lastDiceTable = (): DiceTable | null => lastTable;
let state: HostState = { ask: null, warm: false, table: null, roll: null, failed: false, ready: false }, cooling: ReturnType<typeof setTimeout> | null = null, asks = 0;
const listeners = new Set<() => void>();
const set = (next: HostState): void => { state = next; for (const tell of listeners) tell(); };
const keep = (): void => {
  if (cooling) clearTimeout(cooling);
  cooling = null;
  if (homed) return;
  cooling = setTimeout(() => { cooling = null; if (!state.ask && !state.table) set({ ...state, warm: false, ready: false }); }, KEEP_MS);
};

export const diceHost = {
  subscribe: (tell: () => void): (() => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; },
  get: (): HostState => state,
};

/** Gets the dice ready ahead of showing them. Safe to call again and again; nothing waits on it failing. */
export function warmDice(): void {
  void fetchPictures().catch(() => undefined);
  void readySounds().catch(() => undefined);
  if (!state.warm) set({ ...state, warm: true });
  keep();
}

/** Shows the dice over the app. `onDone` runs when the roll is over and OK is pressed. */
export function showDice(ask: Omit<DiceAsk, 'id'>): void {
  warmDice();
  set({ ...state, ask: { ...ask, id: ++asks }, warm: true });
}

/** The showing is over (OK, or the back button once the roll is done). */
export function doneDice(): void {
  const ask = state.ask;
  if (!ask) return;
  set({ ...state, ask: null, warm: true });
  keep();
  ask.onDone();
}

/** Lays the dice table under the page, or takes it away (null) when the page leaves. Safe to call again with the same table. */
export function layTable(table: DiceTable | null): void {
  if (table) { homed = true; lastTable = table; warmDice(); }
  if (table === state.table) return;
  set({ ...state, table, roll: table ? state.roll : null, warm: state.warm || !!table });
  if (!table) keep();
}

/** Throws the table's dice. */
export function rollTable(roll: Omit<TableRoll, 'id'>): void {
  if (!state.table) return;
  set({ ...state, roll: { ...roll, id: ++asks } });
}

/** The roll has been read: the dice go back in the hand. */
export function gatherTable(): void {
  if (state.roll) set({ ...state, roll: null });
}

/** The scene is built and drawn once: showing the dice now only reveals them. */
export function readyDice(): void {
  if (!state.ready) set({ ...state, ready: true });
}

/**
 * True once the dice can be shown at once (or never will be), or after `capMs` at the latest. The launch
 * animation waits on it, so the app opens on a Play tab whose table is already there (owner 2026-12-30:
 * "opening the page shouldn't do anything at all") without a slow phone holding the whole app up.
 */
export function useDiceSettled(capMs: number): boolean {
  const { ready, failed } = useSyncExternalStore(diceHost.subscribe, diceHost.get, diceHost.get);
  const [late, setLate] = useState<boolean>(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), capMs);
    return () => clearTimeout(timer);
  }, [capMs]);
  return ready || failed || late;
}

/** The phone can't draw the dice at all: pages that lay a table go without. */
export function failDice(): void {
  if (!state.failed) set({ ...state, failed: true });
}
