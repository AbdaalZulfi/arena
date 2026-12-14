// Web push (the web app, which iPhones use from the Home Screen): OneSignal's Web SDK v16, loaded on
// demand. Android has push.native.ts with the same functions. PLAN.md 3.10.
import { externalId, ONESIGNAL_APP_ID, ONESIGNAL_SAFARI_WEB_ID, WEB_PUSH_HOST, type PushState } from '@/src/core/push/config';

type OneSignalWeb = {
  init(options: { appId: string; safari_web_id?: string }): Promise<void>;
  login(externalId: string): Promise<void>;
  logout(): Promise<void>;
  Notifications: { permission: boolean; isPushSupported(): boolean; requestPermission(): Promise<void> };
  User: { PushSubscription: { optedIn?: boolean; optIn(): Promise<void>; optOut(): Promise<void> } };
};

declare global {
  interface Window {
    OneSignalDeferred?: ((os: OneSignalWeb) => void | Promise<void>)[];
  }
}

let ready: Promise<OneSignalWeb | null> | null = null;

function available(): boolean {
  return typeof window !== 'undefined' && !!ONESIGNAL_APP_ID && window.location.hostname === WEB_PUSH_HOST;
}

/** An iPhone or iPad in Safari, not the Home Screen app (where web push isn't allowed). */
function iosBrowserTab(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

function sdk(): Promise<OneSignalWeb | null> {
  if (!available()) return Promise.resolve(null);
  if (!ready) {
    ready = new Promise((resolve) => {
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async (os) => {
        try {
          await os.init({ appId: ONESIGNAL_APP_ID, ...(ONESIGNAL_SAFARI_WEB_ID ? { safari_web_id: ONESIGNAL_SAFARI_WEB_ID } : {}) });
          resolve(os);
        } catch {
          resolve(null);
        }
      });
      const script = document.createElement('script');
      script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
      script.defer = true;
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return ready;
}

/** Starts push. On the web a tap opens the page itself (web_url), so onOpen isn't needed here. */
export function startPush(_onOpen: (path: string) => void): void {
  if (available() && !iosBrowserTab()) void sdk();
}

/** Ties this device to the signed-in user (their Arena id), or unties it on sign-out. */
export function linkUser(userId: number | null): void {
  if (!available() || iosBrowserTab()) return;
  void sdk().then((os) => {
    if (!os) return;
    void (userId === null ? os.logout() : os.login(externalId(userId))).catch(() => undefined);
  });
}

export async function pushState(): Promise<PushState> {
  if (iosBrowserTab()) return 'install';
  const os = await sdk();
  if (!os || !os.Notifications.isPushSupported()) return 'unsupported';
  if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return 'blocked';
  return os.Notifications.permission && os.User.PushSubscription.optedIn ? 'on' : 'off';
}

/** Asks the browser (it must come from a tap) and subscribes. */
export async function turnOn(): Promise<PushState> {
  const os = await sdk();
  if (!os) return pushState();
  try {
    if (!os.Notifications.permission) await os.Notifications.requestPermission();
    if (os.Notifications.permission) await os.User.PushSubscription.optIn();
  } catch {
    // The state below says what happened.
  }
  return pushState();
}

export async function turnOff(): Promise<PushState> {
  const os = await sdk();
  if (os) await os.User.PushSubscription.optOut().catch(() => undefined);
  return pushState();
}
