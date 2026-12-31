import { useSyncExternalStore } from 'react';

// Whether the launch animation has left the screen. Kept outside any component: the animation is at the
// app's root and what waits for it (things that show for a few seconds only) is far below.
let over = false;
const watchers = new Set<() => void>();

/** The launch animation is gone: the app itself is in sight. */
export function launchOver(): void {
  if (over) return;
  over = true;
  watchers.forEach((w) => w());
}

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

/** False while the launch animation still covers the app. */
export function useLaunched(): boolean {
  return useSyncExternalStore(watch, () => over, () => over);
}
