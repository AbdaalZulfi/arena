import type { BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { useEffect, useMemo, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Back closes what is open before it changes the page (owner report 2026-12-30: with a player's sheet open
 * on Stats, Android's Back left the sheet up and changed the page behind it).
 *
 * A Gorhom sheet is not a window of its own, so nothing tells it about Back: the press went straight to the
 * router, which went back a tab. Here everything that opens over a page (every sheet, the side panel) says
 * so while it is open, and Back closes the top-most one:
 * - Android: the back key and the back gesture, taken before the router hears of them.
 * - Browsers: Back there is a step in the tab's history, so while anything is open one extra entry (the
 *   marker) stands on top of the page's own. Back steps off it; that step closes the top-most thing and is
 *   kept from the router, so the page stays. Closing any other way takes the marker away again.
 * - iPhones have no Back for this to answer.
 */

interface Open {
  id: number;
  close: () => void;
}

/** What is open now, the top-most last. */
const open: Open[] = [];
let ids = 0;

function opened(close: () => void): number {
  const id = ++ids;
  open.push({ id, close });
  listen();
  return id;
}

function closed(id: number): void {
  const at = open.findIndex((o) => o.id === id);
  if (at < 0) return; // Back closed it already
  open.splice(at, 1);
  listen();
}

/**
 * Closes the top-most open sheet or panel; false when nothing is open. A window of its own (the side
 * panel) hears of Back itself and asks this, so that a sheet opened inside it closes before it does.
 */
export function closeTop(): boolean {
  const top = open.pop();
  if (!top) return false;
  listen();
  top.close();
  return true;
}

// ---- Android: one listener while anything is open, added again each time so it is the newest (the
// newest is asked first, and the router's has been there since the app started).
let press: { remove: () => void } | null = null;

function listen(): void {
  if (Platform.OS === 'android') {
    press?.remove();
    press = open.length ? BackHandler.addEventListener('hardwareBackPress', closeTop) : null;
  } else if (history) {
    if (open.length && !marked) mark();
    else if (!open.length && marked) unmark();
  }
}

// ---- Browsers.
const KEY = 'arenaOpen';
const history = Platform.OS === 'web' && typeof window !== 'undefined' ? window.history : null;
// The browser's own three, kept: the app's router writes through the ones below.
const raw = history && { push: history.pushState.bind(history), replace: history.replaceState.bind(history), go: history.go.bind(history) };
/** The marker is the tab's current entry. */
let marked = false;
/** The router's name for the page the marker stands on. */
let page: unknown;
/** Steps back we asked for ourselves, still on their way (a step lands a moment after it is asked for). */
let asked = 0;
let askedAt = 0;
/** The router's own step back, lengthened past the marker, on its way. */
let routerStep = false;
/** How the router rewrote the page while the marker stood on it: owed to the page's own entry. */
let owed: { state: unknown; url?: string | URL | null } | null = null;

function mark(): void {
  page = history?.state?.id;
  raw?.push({ ...history?.state, [KEY]: true }, '');
  marked = true;
}

function unmark(): void {
  marked = false;
  asked++;
  askedAt = Date.now();
  raw?.go(-1);
}

/** On the page's own entry again: it takes whatever the router wrote while the marker stood on it. */
function settle(): void {
  if (owed) raw?.replace(owed.state, '', owed.url);
  owed = null;
}

function onPop(event: PopStateEvent): void {
  if (routerStep) {
    // The router went back itself, with something open: its step was counted past the marker, and is its own.
    routerStep = false;
    marked = false;
    owed = null;
    return;
  }
  if (asked > 0 && Date.now() - askedAt < 1000) {
    asked--;
    event.stopImmediatePropagation();
    settle();
    return;
  }
  asked = 0;
  const here = history?.state as { id?: unknown; [KEY]?: boolean } | null;
  if (!marked) {
    // Forward onto a marker that Back already answered: nothing is open, so step off it again.
    if (here?.[KEY]) {
      event.stopImmediatePropagation();
      unmark();
    }
    return;
  }
  marked = false;
  // A jump somewhere else (the browser's history list) is a change of page, and the router's to make.
  if (here?.[KEY] || here?.id !== page) {
    owed = null;
    return;
  }
  // One step back, off the marker: Back, with something open. The router never hears of it.
  event.stopImmediatePropagation();
  settle();
  closeTop(); // and the marker goes back on if something is still open under it
}

if (history && raw) {
  // A reload with something open comes back on the marker, with nothing open.
  if (history.state?.[KEY]) raw.replace({ ...history.state, [KEY]: undefined }, '');
  // The router knows nothing of the marker, so what it writes while the marker is the current entry is
  // put where it meant it. A new page takes the marker's place (no marker is left under it):
  history.pushState = (state, unused, url) => {
    if (!marked) return raw.push(state, unused, url);
    marked = false;
    owed = null;
    raw.replace(state, unused, url);
  };
  // a rewrite of the page goes on the marker now, and on the page's own entry once the marker is gone:
  history.replaceState = (state, unused, url) => {
    if (!marked) return raw.replace(state, unused, url);
    owed = { state, url };
    raw.replace({ ...(state as object | null), [KEY]: true }, unused, url);
  };
  // and a step back counts the marker as well.
  history.go = (delta) => {
    if (!marked || !delta || delta > 0) return raw.go(delta);
    routerStep = true;
    setTimeout(() => (routerStep = false), 300); // at the very start of the history no step is taken
    raw.go(delta - 1);
  };
  history.back = () => history.go(-1);
  // Before the router's own listener, so a step that only closed something can be kept from it.
  window.addEventListener('popstate', onPop, true);
}

/** While `isOpen`, Back closes this: for something shown by a flag (the side panel). */
export function useBackCloses(isOpen: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!isOpen) return;
    const id = opened(() => latest.current());
    return () => closed(id);
  }, [isOpen]);
}

type Told = Pick<BottomSheetModalProps, 'onChange' | 'onAnimate' | 'onDismiss'>;

/**
 * For a Gorhom sheet, which is opened by `present()` and so has no flag: spread the result on the
 * BottomSheetModal, and Back closes it while it is open. It is open from the moment it starts to rise until
 * it has gone down again, or been put away under another sheet. Callbacks of your own go in `told`.
 */
export function useSheetBack(close: () => void, told: Told = {}): Required<Told> {
  const latest = useRef({ close, told });
  latest.current = { close, told };
  const id = useRef<number | null>(null);
  const on = useMemo(() => {
    const set = (isOpen: boolean) => {
      if (isOpen === (id.current !== null)) return;
      if (isOpen) id.current = opened(() => latest.current.close());
      else {
        closed(id.current!);
        id.current = null;
      }
    };
    const handlers: Required<Told> = {
      onAnimate: (from, to, ...rest) => {
        if (to >= 0) set(true);
        latest.current.told.onAnimate?.(from, to, ...rest);
      },
      onChange: (index, ...rest) => {
        set(index >= 0);
        latest.current.told.onChange?.(index, ...rest);
      },
      onDismiss: () => {
        set(false);
        latest.current.told.onDismiss?.();
      },
    };
    return { set, handlers };
  }, []);
  // The page it belongs to went away with it open.
  useEffect(() => () => on.set(false), [on]);
  return on.handlers;
}
