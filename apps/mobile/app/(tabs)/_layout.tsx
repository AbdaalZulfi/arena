import { Tabs } from 'expo-router';
import { Dices, History, Settings, Trophy, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '@/src/core/shell/Header';
import { colors, fonts, iconSize, iconStroke } from '@/src/theme/tokens';

const icon =
  (Icon: LucideIcon) =>
  ({ color }: { color: unknown }) => <Icon size={iconSize.lg} strokeWidth={iconStroke} color={String(color)} />;

/** Bottom tabs Play, Stats, History, Settings (PLAN.md 8). */
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        header: () => <Header />,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          height: 68 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Play', tabBarIcon: icon(Dices) }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats', tabBarIcon: icon(Trophy) }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon(History) }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon(Settings) }} />
    </Tabs>
  );
}
