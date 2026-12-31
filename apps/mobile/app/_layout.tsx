import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Redirect, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { LeagueProvider } from '@/src/core/league/LeagueProvider';
import { usePush } from '@/src/core/push/usePush';
import { persistOptions, queryClient } from '@/src/core/query/client';
import { SessionProvider, useSession } from '@/src/core/session/SessionProvider';
import { DiceHost, UnderDice } from '@/src/core/dice/DiceStage';
import { useDiceSettled, warmDice } from '@/src/core/dice/host';
import { LaunchSplash } from '@/src/core/shell/LaunchSplash';
import { StageProvider } from '@/src/core/shell/Stage';
import { useAppUpdates } from '@/src/core/shell/useAppUpdates';
import { useFollowSystemTheme } from '@/src/core/shell/useFollowSystemTheme';
import { colors, fonts, themeName } from '@/src/theme/tokens';
import { ToastProvider } from '@/src/ui/Toast';
// Back closes an open sheet or panel before it changes the page. Loaded here, with the app itself, so that
// in a browser it is listening for Back before the router is (the first to listen is the first to hear).
import '@/src/ui/back';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

// Web: the page behind the app and the browser bar follow the theme (index.html sets them early).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.style.setProperty('--bg', colors.bg);
  document.documentElement.style.background = colors.bg;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.bg);
  // Scrollbars in the theme (user request 2026-12-17): a slim thumb on no track, brighter while held
  // or hovered, so a long page on a tablet or desktop doesn't show the browser's grey bar.
  // Chrome ignores all of the ::-webkit- rules once scrollbar-width or scrollbar-color is set (that brought
  // Windows' arrows back, owner 2026-12-22), so those two are only for browsers without them (Firefox).
  // Touch screens keep their own floating bar, which takes no room.
  const bars = document.createElement('style');
  bars.textContent = `
    @supports not selector(::-webkit-scrollbar) { * { scrollbar-width: thin; scrollbar-color: ${colors.track} transparent; } }
    @media (pointer: fine) {
      ::-webkit-scrollbar { width: 10px; height: 10px; }
      ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${colors.track}; border-radius: 5px; border: 3px solid transparent; background-clip: padding-box; }
      ::-webkit-scrollbar-thumb:hover, ::-webkit-scrollbar-thumb:active { background-color: ${colors.textMuted}; border-width: 2px; }
      ::-webkit-scrollbar-button { display: none; }
    }
  `;
  document.head.appendChild(bars);
}

const base = themeName === 'light' ? DefaultTheme : DarkTheme;
const theme = {
  ...base,
  colors: {
    ...base.colors,
    primary: colors.text,
    // See-through: the navigator paints this behind every screen, and a tab that is a stage (Play's dice table)
    // has to be seen through to the dice under the app. Every screen has its own background (the Stack's
    // contentStyle below, the tabs' sceneStyle), and the app's root is the page colour.
    background: 'transparent',
    card: colors.bg,
    text: colors.text,
    border: colors.border,
  },
};

export default function RootLayout() {
  // Pulp Display (Brent Anderson; licensed by the owner, 2026-12-12), one family per weight.
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: require('@/assets/fonts/PulpDisplay-Regular.ttf'),
    [fonts.medium]: require('@/assets/fonts/PulpDisplay-Medium.ttf'),
    [fonts.bold]: require('@/assets/fonts/PulpDisplay-SemiBold.ttf'),
    [fonts.extraBold]: require('@/assets/fonts/PulpDisplay-Bold.ttf'),
    [fonts.display]: BebasNeue_400Regular,
    // One weight, by its own file: the package's index would pull all fourteen into the app.
    [fonts.card]: require('@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf'),
  });

  // The dice are the first thing the app shows (the Play tab's table), so they are got ready from the start,
  // while the session and the league are still being fetched.
  useEffect(() => warmDice(), []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <SessionProvider>
          <LeagueProvider>
            <ThemeProvider value={theme}>
              <ToastProvider>
                {/* First, so it lies under the app (a page's dice table); for a Lucky Lives roll it lifts itself over everything. */}
                <DiceHost />
                <UnderDice>
                <BottomSheetModalProvider>
                  <StatusBar style={themeName === 'light' ? 'dark' : 'light'} />
                  <StageProvider>
                    <Shell />
                  </StageProvider>
                  <Launch />
                </BottomSheetModalProvider>
                </UnderDice>
              </ToastProvider>
            </ThemeProvider>
          </LeagueProvider>
        </SessionProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}

/** The launch animation over the app while it loads; it hides the native splash itself. */
function Launch() {
  const { ready } = useSession();
  // The app opens on the Play tab, whose table is the dice: the launch waits a moment for them (2.5 s at most).
  const dice = useDiceSettled(2500);
  return <LaunchSplash ready={ready && dice} />;
}

/** Waits for the stored sign-in, then enforces the first-sign-in password change (PLAN.md 7). */
function Shell() {
  const { ready, me } = useSession();
  const segments = useSegments();
  useAppUpdates();
  useFollowSystemTheme();
  usePush();

  if (!ready) return null;
  const onPasswordScreen = segments[0] === 'change-password';
  if (me?.mustChangePassword && !onPasswordScreen) return <Redirect href="/change-password" />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      {/* See-through: a tab can be a stage (Play's dice table), which lies under the whole app (DiceHost). Each tab paints its own background. */}
      <Stack.Screen name="(tabs)" options={{ contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
      <Stack.Screen name="change-password" options={{ gestureEnabled: false }} />
      {/* A fade, not a slide: it opens under the reveal's smoke (Stage). */}
      <Stack.Screen name="face-off" options={{ animation: 'fade' }} />
      {/* Posters: a fade, so the print comes up by itself. */}
      <Stack.Screen name="recap/[seasonId]" options={{ animation: 'fade' }} />
      <Stack.Screen name="recap/tournament/[tournamentId]" options={{ animation: 'fade' }} />
      <Stack.Screen name="poster" options={{ animation: 'fade' }} />
      <Stack.Screen name="tournaments/new" />
      <Stack.Screen name="tournaments/past" />
      <Stack.Screen name="tournaments/[id]" />
      <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
