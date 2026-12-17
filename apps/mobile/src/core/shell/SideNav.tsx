import { useRouter, type Href } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { ChartColumn, ChevronDown, Dices, History, Settings, Trophy, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeagueSwitcher } from '@/src/core/shell/Header';
import { MyAvatar } from '@/src/core/shell/Profile';
import { PANEL_MIN, PANEL_WIDTH, RAIL_WIDTH, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Mark } from '@/src/ui/Mark';
import { Text } from '@/src/ui/Text';
import type { PressState } from '@/src/ui/pressState';

interface NavItem {
  key: string;
  title: string;
  icon: LucideIcon;
  focused: boolean;
  onPress: () => void;
}

export type TabName = 'index' | 'events' | 'stats' | 'history' | 'settings';

/** The app's tabs, in order: the one list the tab bar, the side panel and pages outside the tabs use. */
export const APP_TABS: { name: TabName; title: string; icon: LucideIcon; href: Href }[] = [
  { name: 'index', title: 'Play', icon: Dices, href: '/' },
  { name: 'events', title: 'Events', icon: Trophy, href: '/events' },
  { name: 'stats', title: 'Stats', icon: ChartColumn, href: '/stats' },
  { name: 'history', title: 'History', icon: History, href: '/history' },
  { name: 'settings', title: 'Settings', icon: Settings, href: '/settings' },
];
// Settings is you, at the bottom of the panel: the rest are the panel's list.
const LISTED = APP_TABS.filter((t) => t.name !== 'settings');

/** The tab bar on tablets and desktops: the tabs' own state drives the panel. */
export function SideNav({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const go = (key: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(key);
  };
  const settings = state.routes.find((r) => r.name === 'settings');
  const onSettings = state.routes[state.index]?.name === 'settings';
  const items: NavItem[] = state.routes
    .filter((r) => r.name !== 'settings')
    .map((route) => {
      const focused = state.routes[state.index]?.key === route.key;
      return { key: route.key, title: descriptors[route.key]?.options.title ?? route.name, icon: APP_TABS.find((t) => t.name === route.name)?.icon ?? ChevronDown, focused, onPress: () => go(route.key, focused) };
    });
  return <NavPanel items={items} settingsOn={onSettings} onSettings={settings ? () => go(settings.key, onSettings) : undefined} />;
}

/**
 * Pages outside the tabs (a tournament, a new tournament, past tournaments) keep the panel on tablets
 * and desktops, with the tab they belong to lit (PLAN.md 8). Phones: the page alone.
 */
export function WithNav({ tab, children }: { tab: TabName; children: ReactNode }) {
  const { wide } = useLayout();
  const router = useRouter();
  if (!wide) return <>{children}</>;
  const items: NavItem[] = LISTED.map((t) => ({ key: t.name, title: t.title, icon: t.icon, focused: t.name === tab, onPress: () => router.navigate(t.href) }));
  return (
    <View style={styles.page}>
      <NavPanel items={items} settingsOn={tab === 'settings'} onSettings={() => router.navigate('/settings')} />
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

/**
 * The navigation on tablets and desktops (PLAN.md 8): an 84 px rail of icons with small labels, or from
 * 1280 px a 240 px panel with the league on top. Settings is you, at the bottom.
 */
function NavPanel({ items, settingsOn, onSettings }: { items: NavItem[]; settingsOn: boolean; onSettings?: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { current, leagues } = useLeague();
  const { me } = useSession();
  const full = width >= PANEL_MIN;
  const canSwitch = leagues.length > 1;
  const [switching, setSwitching] = useState<boolean>(false);
  return (
    <View style={[styles.root, { width: full ? PANEL_WIDTH : RAIL_WIDTH, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 14 }, !full && styles.rail]}>
      <Pressable
        accessibilityRole={canSwitch ? 'button' : 'header'}
        accessibilityLabel={canSwitch ? `League ${current?.name ?? ''}, switch league` : (current?.name ?? 'Arena')}
        disabled={!canSwitch}
        onPress={() => setSwitching(true)}
        style={[styles.league, !full && styles.leagueRail]}>
        <Mark size={30} />
        {full && (
          <View style={[styles.flex, styles.leagueLine]}>
            <Text style={styles.leagueName} numberOfLines={1}>
              {current?.name ?? 'Arena'}
            </Text>
            {canSwitch && <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />}
          </View>
        )}
      </Pressable>
      <LeagueSwitcher open={switching} onClose={() => setSwitching(false)} top={insets.top + 72} />
      {items.map(({ key, title, icon: Icon, focused, onPress }) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityState={{ selected: focused }}
          accessibilityLabel={title}
          onPress={onPress}
          style={({ hovered, pressed }: PressState) => [styles.item, !full && styles.itemRail, focused && styles.itemOn, (hovered || pressed) && !focused && styles.itemHover]}>
          <Icon size={full ? 22 : iconSize.lg} strokeWidth={iconStroke} color={focused ? colors.text : colors.textMuted} />
          <Text style={full ? styles.label : styles.labelRail} color={focused ? colors.text : colors.textMuted} fixed>
            {title}
          </Text>
        </Pressable>
      ))}
      {onSettings && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: settingsOn }}
          accessibilityLabel={me ? `${me.name}, settings` : 'Settings'}
          onPress={onSettings}
          style={({ hovered, pressed }: PressState) => [styles.me, !full && styles.meRail, settingsOn && styles.itemOn, (hovered || pressed) && !settingsOn && styles.itemHover]}>
          {me ? <MyAvatar size={full ? 38 : 34} /> : <Settings size={iconSize.lg} strokeWidth={iconStroke} color={settingsOn ? colors.text : colors.textMuted} />}
          {full && (
            <>
              <View style={styles.flex}>
                <Text style={styles.meName} numberOfLines={1} fixed>
                  {me?.name ?? 'Settings'}
                </Text>
                <Text variant="small" muted numberOfLines={1} fixed>
                  {me ? (me.role === 'ADMIN' ? 'Admin' : 'Player') : 'Not signed in'}
                </Text>
              </View>
              <Settings size={20} strokeWidth={iconStroke} color={colors.textMuted} />
            </>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  root: { height: '100%', borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.bg, paddingHorizontal: 12, gap: 4 },
  rail: { alignItems: 'center', paddingHorizontal: 8 },
  league: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 10, paddingBottom: 22 },
  leagueRail: { paddingHorizontal: 0, paddingBottom: 20 },
  leagueLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  leagueName: { fontFamily: fonts.extraBold, fontSize: 17, lineHeight: 21 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 48, paddingHorizontal: 12, borderRadius: radius.control, alignSelf: 'stretch' },
  itemRail: { flexDirection: 'column', justifyContent: 'center', gap: 4, height: 62, paddingHorizontal: 0 },
  itemOn: { backgroundColor: colors.surface },
  itemHover: { backgroundColor: colors.surface, opacity: 0.85 },
  label: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  labelRail: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 15 },
  me: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.control, alignSelf: 'stretch' },
  meRail: { justifyContent: 'center', padding: 8 },
  meName: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 18 },
  flex: { flex: 1 },
});
