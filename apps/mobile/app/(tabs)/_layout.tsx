import { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRecapOnce } from '@/src/core/season/useRecapOnce';
import { Header } from '@/src/core/shell/Header';
import { HeaderSlotProvider } from '@/src/core/shell/HeaderSlot';
import { LiveNow } from '@/src/core/shell/LiveNow';
import { APP_TABS, SideNav } from '@/src/core/shell/SideNav';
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
  const insets = useSafeAreaInsets();
  useRecapOnce();
  const scale = useUiScale();
  const { wide } = useLayout();
  // Small windows (split screen, pop-ups, small phones): icons only; the titles stay as accessibility labels.
  const compact = scale < 0.9;
  // Where the header ends: on phones what's on now floats just under it, over every tab.
  const [headerHeight, setHeaderHeight] = useState<number>(0);
  return (
    <HeaderSlotProvider>
    <Tabs
      tabBar={wide ? (props) => <SideNav {...props} /> : undefined}
      screenOptions={{
        tabBarPosition: wide ? 'left' : 'bottom',
        header: ({ options }) => (
          // Every tab has its own copy of the header; one that's hidden measures nothing.
          <View onLayout={(e) => e.nativeEvent.layout.height > 0 && setHeaderHeight(e.nativeEvent.layout.height)}>
            <Header title={wide ? options.title : undefined} />
            <UpdateBanner />
          </View>
        ),
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          height: (compact ? 52 : Math.max(64, Math.round(68 * scale))) + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        tabBarShowLabel: !compact,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
        // Phones have the tab bar over the system's bar at the bottom; with the tabs at the side, the page
        // itself stops above it (owner report 2026-12-19: a tablet's bar sat on top of Spin).
        sceneStyle: { backgroundColor: colors.bg, paddingBottom: wide ? insets.bottom : 0, paddingRight: wide ? insets.right : 0 },
      }}>
      {APP_TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title, tabBarIcon: icon(t.icon) }} />
      ))}
    </Tabs>
    <LiveNow wide={wide} top={headerHeight} />
    </HeaderSlotProvider>
  );
}
