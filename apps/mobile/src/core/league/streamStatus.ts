import { useSyncExternalStore } from 'react';

/**
 * Whether the league's event stream is connected right now. While it is, every change reaches this phone
 * by itself and nothing needs asking for; while it isn't (no signal, the server restarting, the first
 * moment after opening the app), screens that must stay current look again every few seconds instead.
 */
let up = false;
const listeners = new Set<() => void>();

export function setStreamUp(next: boolean): void {
  if (up === next) return;
  up = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => up;

export function useStreamUp(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}

/** How often to look again: never while the stream is up, every `ms` while it's down. */
export function usePollWhenStreamDown(ms: number): number | false {
  return useStreamUp() ? false : ms;
}
