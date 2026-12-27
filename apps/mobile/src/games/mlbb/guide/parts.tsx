import { useRouter, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useGuideData, type Hero } from '@/src/games/mlbb/guide/useGuide';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** The guide's pages: one column, the phone's width, centred on big screens. */
export const COLUMN = 560;

export function useColumn(): number {
  const { pageWidth, gutter } = useLayout();
  return Math.min(pageWidth - gutter * 2, COLUMN);
}

export function useBack(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

export const guideHref = {
  heroes: '/guide' as Href,
  hero: (id: number, thing?: string): Href => (thing ? `/guide/hero/${id}?thing=${encodeURIComponent(thing)}` : `/guide/hero/${id}`) as Href,
  /** A build for this hero against one enemy. */
  fight: (id: number, enemy: number): Href => `/guide/hero/${id}/against/${enemy}` as Href,
  items: '/guide/items' as Href,
  emblems: '/guide/emblems' as Href,
  spells: '/guide/spells' as Href,
  /** Admins: our numbers against the game's. */
  differences: '/guide/differences' as Href,
  thing: (key: string): Href => `/guide/thing/${encodeURIComponent(key)}` as Href,
};

/** A page with a back button, a short title beside it and icon buttons at the right. */
export function GuidePage({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={[styles.top, { width: width + space.edge * 2 - 12 }]}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
        <Text variant="subheading" accessibilityRole="header" numberOfLines={1} style={styles.flex}>
          {title ?? ''}
        </Text>
        {actions}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + space.section + space.md }}>
        <View style={[styles.column, { width }]}>{children}</View>
      </ScrollView>
    </View>
  );
}

/** A small muted label over a thin line, as on the Hall of Fame. */
export function Label({ children, first }: { children: string; first?: boolean }) {
  return (
    <Text variant="label" muted accessibilityRole="header" style={[styles.label, first && styles.labelFirst]}>
      {children}
    </Text>
  );
}

/** One line of a ledger: a picture, a name, one line under it, and a word at the right. */
export function Line({ icon, title, sub, subColor, side, onPress, label }: { icon: ReactNode; title: string; sub?: string; subColor?: string; side?: string; onPress?: () => void; label?: string }) {
  const body = (
    <>
      {icon}
      <View style={styles.flex}>
        <Text variant="subheading">{title}</Text>
        {!!sub && <Text color={subColor ?? colors.textMuted}>{sub}</Text>}
      </View>
      {!!side && (
        <Text variant="label" muted numeric>
          {side}
        </Text>
      )}
    </>
  );
  if (!onPress) return <View style={styles.line}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress} style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** A hero's portrait with the name under it, for grids. */
export function HeroCell({ hero, size, onPress }: { hero: Hero; size: number; onPress: () => void }) {
  const { roles } = useGuideData();
  const role = roles.find((r) => r.name === hero.primaryRole);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hero.name} onPress={onPress} style={({ pressed }) => [{ width: size }, styles.cell, pressed && styles.dim]}>
      <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, role?.color)} icon={role?.icon} size={size} portraitId={hero.hasPortrait ? hero.id : null} bare />
      <Text variant="label" muted numberOfLines={1} style={styles.cellName}>
        {hero.name}
      </Text>
    </Pressable>
  );
}

/** A name in the poster face, as big as the column lets one line be. */
export function Poster({ text, width, max, min }: { text: string; width: number; max: number; min: number }) {
  // Bebas Neue's capitals are about 0.42 of their size wide.
  const size = Math.max(min, Math.min(max, Math.floor(width / (text.length * 0.45))));
  return (
    <Text fixed accessibilityRole="header" numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 0.96) }}>
      {text.toUpperCase()}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  top: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: space.touch },
  column: { alignSelf: 'center' },
  label: { marginTop: space.section, paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  labelFirst: { marginTop: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  cell: { gap: space.xs },
  cellName: { textAlign: 'center' },
  dim: { opacity: 0.7 },
});
