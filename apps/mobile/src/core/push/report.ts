import type { ArenaClient } from '@arena/shared';
import { Platform } from 'react-native';

import type { PushState } from '@/src/core/push/config';

/**
 * App first (user decision 2026-12-14): the Android app tells Arena whether its push is on, at start
 * and when the switch changes. While it's on, Arena sends that user's pushes to the app only, never
 * also to a browser. The web never reports; a failed report just waits for the next start.
 */
export function reportAppPush(client: ArenaClient, state: PushState): void {
  if (Platform.OS === 'web' || state === 'unsupported') return;
  void client.PUT('/v1/me/push/app', { body: { on: state === 'on' } }).catch(() => undefined);
}
