import { Tabs } from 'expo-router';

import { colors } from '@/src/theme/tokens';

// Icons (wheel, trophy, clock, sliders), the gold active bar and the slim header arrive in milestone 5.
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.mute,
        tabBarStyle: { backgroundColor: colors.surface1, borderTopColor: colors.line },
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Play' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
