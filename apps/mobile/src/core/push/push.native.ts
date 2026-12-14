// Android push: OneSignal's React Native SDK (native code: needs an APK built with it, PLAN.md 3.10).
// The web has push.ts with the same functions.
import { OneSignal, type NotificationClickEvent } from 'react-native-onesignal';

import { externalId, ONESIGNAL_APP_ID, type PushState } from '@/src/core/push/config';

let started = false;

/** Starts push once; a tap on a notification opens its page (data.path) in the app. */
export function startPush(onOpen: (path: string) => void): void {
  if (started || !ONESIGNAL_APP_ID) return;
  started = true;
  try {
    OneSignal.initialize(ONESIGNAL_APP_ID);
    OneSignal.Notifications.addEventListener('click', (event: NotificationClickEvent) => {
      const path = (event.notification.additionalData as { path?: unknown } | undefined)?.path;
      if (typeof path === 'string' && path.startsWith('/')) onOpen(path);
    });
  } catch {
    // An APK built before push (the native part is missing): push stays off.
    started = false;
  }
}

/** Ties this phone to the signed-in user (their Arena id), and asks for permission once after sign-in. */
export function linkUser(userId: number | null): void {
  if (!started) return;
  if (userId === null) {
    OneSignal.logout();
    return;
  }
  OneSignal.login(externalId(userId));
  void OneSignal.Notifications.canRequestPermission().then((ask) => {
    if (ask) void OneSignal.Notifications.requestPermission(false);
  });
}

export async function pushState(): Promise<PushState> {
  if (!started) return 'unsupported';
  const allowed = await OneSignal.Notifications.getPermissionAsync();
  if (!allowed) return (await OneSignal.Notifications.canRequestPermission()) ? 'off' : 'blocked';
  return (await OneSignal.User.pushSubscription.getOptedInAsync()) ? 'on' : 'off';
}

/** Asks (or opens the phone's settings if it was refused before) and subscribes. */
export async function turnOn(): Promise<PushState> {
  if (!started) return 'unsupported';
  const allowed = await OneSignal.Notifications.requestPermission(true);
  if (allowed) OneSignal.User.pushSubscription.optIn();
  return pushState();
}

export async function turnOff(): Promise<PushState> {
  if (!started) return 'unsupported';
  OneSignal.User.pushSubscription.optOut();
  return pushState();
}
