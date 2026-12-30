import { fetchPictures } from '@/src/core/dice/pictures';
import { readySounds } from '@/src/core/dice/sounds';

/** One showing of the dice: what they are to add up to (null: three fair dice) and what to do when OK is pressed. */
export interface DiceAsk { id: number; title: string; lives: number | null; onDone: () => void }
interface HostState { ask: DiceAsk | null; warm: boolean }

/**
 * The dice live in one place over the whole app (DiceHost, in the root layout) and are got ready ahead of
 * being shown, the way a game loads on its loading screen: `warmDice` has the pictures fetched, the sounds
 * made and the scene built and drawn once out of sight; `showDice` then only has to reveal it. They are
 * let go a while after their last use, so they hold no memory while nobody is rolling.
 */
const KEEP_MS = 90_000;
let state: HostState = { ask: null, warm: false }, cooling: ReturnType<typeof setTimeout> | null = null, asks = 0;
const listeners = new Set<() => void>();
const set = (next: HostState): void => { state = next; for (const tell of listeners) tell(); };
const keep = (): void => {
  if (cooling) clearTimeout(cooling);
  cooling = setTimeout(() => { cooling = null; if (!state.ask) set({ ask: null, warm: false }); }, KEEP_MS);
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
  set({ ask: { ...ask, id: ++asks }, warm: true });
}

/** The showing is over (OK, or the back button once the roll is done). */
export function doneDice(): void {
  const ask = state.ask;
  if (!ask) return;
  set({ ask: null, warm: true });
  keep();
  ask.onDone();
}
