import Constants from 'expo-constants';

/**
 * OneSignal's App ID (public; PLAN.md 3.10), from app.json extra.oneSignalAppId. Empty: push is off
 * in this build and every push call does nothing. The REST API key never ships in the app.
 */
export const ONESIGNAL_APP_ID: string = (Constants.expoConfig?.extra?.oneSignalAppId as string | undefined) ?? '';

/**
 * The user's OneSignal external id: "arena-" + their user id (OneSignal rejects "1" and other bare
 * placeholder values; the server sends to the same string).
 */
export const externalId = (userId: number): string => `arena-${userId}`;

/** Safari on a Mac needs this id too (public; from OneSignal's web setup). */
export const ONESIGNAL_SAFARI_WEB_ID: string = (Constants.expoConfig?.extra?.oneSignalSafariWebId as string | undefined) ?? '';

/** Where web push works: the production site (OneSignal checks the origin). Elsewhere it's off. */
export const WEB_PUSH_HOST = 'arena.abdaalrana.com';

/**
 * Off: nothing to do (on, but blocked in the phone's settings, shows as 'blocked'). install: an iPhone
 * gets push only from the Home Screen app. unsupported: this build, browser or address has no push.
 */
export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported';
