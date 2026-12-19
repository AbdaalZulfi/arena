import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * Tells Arena something is on for as long as this screen has it on, so others can be shown it (you're
 * choosing a card, you're at your match): when it starts, every 8 seconds while it lasts (the server lets
 * it lapse after 20), and when it ends. The app in the background, the phone locked, the tab hidden or the
 * page left all count as ending it (owner 2026-12-18: it showed for a minute after).
 */
export function useWhileHere(on: boolean, tell: (here: boolean) => void): void {
  const send = useRef<(here: boolean) => void>(tell);
  send.current = tell;
  useEffect(() => {
    if (!on) return;
    send.current(true);
    const renew = setInterval(() => {
      if (AppState.currentState === 'active') send.current(true);
    }, 8_000);
    const app = AppState.addEventListener('change', (s) => send.current(s === 'active'));
    const leaving = () => send.current(false);
    if (Platform.OS === 'web') window.addEventListener('pagehide', leaving);
    return () => {
      clearInterval(renew);
      app.remove();
      if (Platform.OS === 'web') window.removeEventListener('pagehide', leaving);
      send.current(false);
    };
  }, [on]);
}
