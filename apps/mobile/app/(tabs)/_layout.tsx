import { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRecapOnce } from '@/src/core/season/useRecapOnce';
import { Header } from '@/src/core/shell/Header';
import { HeaderSlotProvider, useHeaderSlotValue } from '@/src/core/shell/HeaderSlot';
import { LiveNow } from '@/src/core/shell/LiveNow';
import { APP_TABS, SideNav } from '@/src/core/shell/SideNav';
import { TabBarMelt } from '@/src/core/shell/TabBarMelt';
import { tabBarHeight } from '@/src/core/shell/tabBar';
import { UpdateBanner } from '@/src/core/shell/UpdateBanner';
import { useLayout } from '@/src/theme/layout';
import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, iconSize, iconStroke } from '@/src/theme/tokens';

const icon =
  (Icon: LucideIcon) =>
  ({ color }: { color: unknown }) => <Icon size={iconSize.lg} strokeWidth={iconStroke} color={String(color)} />;

/**
 * Play, Events, Stats, History, Settings (PLAN.md 8, 8.7): bottom tabs on phones; on tablets and
 * desktops a rail or side panel on the left, with Settings as you at the bottom.
 */
export default function TabLayout() {
  return (
    <HeaderSlotProvider>
      <AppTabs />
    </HeaderSlotProvider>
  );
}

function AppTabs() {
  const insets = useSafeAreaInsets();
  useRecapOnce();
  const scale = useUiScale();
  const { wide } = useLayout();
  // Small windows (split screen, pop-ups, small phones): icons only; the titles stay as accessibility labels.
  const compact = scale < 0.9;
  // Where the header ends: on phones what's on now floats just under it, over every tab.
  const [headerHeight, setHeaderHeight] = useState<number>(0);
  // A tab that is a stage (Play's dice table, owner 2026-12-31: "edge to edge", "so it has the header"):
  // its page runs under the header and the tab bar, which sit on it see-through, in the theme's colours as
  // the table is. While the stage has the whole screen (a roll) they step out.
  const slot = useHeaderSlotValue();
  const stageOf = (route: string): boolean => !!slot?.stage && slot.owner === route;
  const anyStage = APP_TABS.some((t) => stageOf(t.name));
  const hidden = anyStage && !!slot?.hidden;
  const barSeen = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    // On the native driver, as the bar's own animations are (a value on that view can't be driven any other way).
    Animated.timing(barSeen, { toValue: hidden ? 0 : 1, duration: 200, useNativeDriver: true }).start();
  }, [hidden, barSeen]);
  return (
    <>
    <Tabs
      tabBar={wide ? (props) => <SideNav {...props} /> : undefined}
      screenOptions={({ route, navigation }) => {
        const stage = stageOf(route.name);
        // A stage's page is see-through, and a browser keeps the other tabs' pages drawn under the one in view.
        const behind = anyStage && !stage && !navigation.isFocused();
        return {
        tabBarPosition: wide ? 'left' : 'bottom',
        headerTransparent: stage,
        header: ({ options }) => (
          // Every tab has its own copy of the header; one that's hidden measures nothing.
          <View onLayout={(e) => e.nativeEvent.layout.height > 0 && setHeaderHeight(e.nativeEvent.layout.height)}>
            <Header title={wide ? options.title : undefined} stage={stage} hidden={stage && hidden} />
            <UpdateBanner />
          </View>
        ),
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          // No line and no shadow (Android's own): the page melts into the tabs (TabBarMelt), on a stage it runs under them.
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          height: tabBarHeight(scale, insets.bottom),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
          // On a stage the bar lies over the page; elsewhere the page stops above it.
          // Stepped out, it must not take the taps meant for what the stage shows in its place.
          // Always this one value, on every tab: a bar that stopped carrying it would keep whatever it was last set to.
          opacity: barSeen,
          ...(stage ? { position: 'absolute' as const, pointerEvents: hidden ? ('none' as const) : ('auto' as const) } : null),
        },
        tabBarBackground: stage ? undefined : () => <TabBarMelt />,
        tabBarShowLabel: !compact,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
        // Phones have the tab bar over the system's bar at the bottom; with the tabs at the side, the page
        // itself stops above it (owner report 2026-12-19: a tablet's bar sat on top of Spin).
        // A stage's page is see-through: what it stands on (the dice table, under the whole app) shows through.
        sceneStyle: { backgroundColor: stage ? 'transparent' : colors.bg, display: behind ? 'none' : 'flex', paddingBottom: wide ? insets.bottom : 0, paddingRight: wide ? insets.right : 0 },
        };
      }}>
      {APP_TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title, tabBarIcon: icon(t.icon) }} />
      ))}
    </Tabs>
    <LiveNow wide={wide} top={headerHeight} hidden={hidden} />
    </>
  );
}
