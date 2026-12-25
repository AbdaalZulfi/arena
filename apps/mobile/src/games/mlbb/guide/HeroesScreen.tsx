import { useRouter } from 'expo-router';
import { Backpack, ChevronLeft, Hexagon, Search, SearchX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroCell, guideHref, useBack, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

const GAP = 10;
const TILE = 80;

/**
 * The guide's way in (PLAN.md 8.9): every hero, found by name or by role, with Items and Emblems behind
 * two icons. No pick counts or win rates here either: it teaches the game, it doesn't scout the league.
 */
export function HeroesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  const { pageWidth } = useLayout();
  // The list is as wide as the page, so its scrollbar (big screens) sits at the edge, not over the heroes.
  const side = Math.max(0, (pageWidth - width) / 2);
  const { entries, roles } = useGuideData();
  const [query, setQuery] = useState<string>('');
  const [role, setRole] = useState<string | null>(null);
  const columns = Math.max(4, Math.floor((width + GAP) / (TILE + GAP)));
  const cell = Math.floor((width - GAP * (columns - 1)) / columns);
  const shown = useMemo<GuideEntry[]>(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => (!q || e.hero.name.toLowerCase().includes(q)) && (!role || e.hero.primaryRole === role || e.hero.secondaryRole === role));
  }, [entries, query, role]);
  const tiles = roles.filter((r) => r.active).sort((a, b) => a.sortOrder - b.sortOrder);

  const header = (
    <View style={styles.header}>
      <View style={styles.search}>
        <Search size={iconSize.md} strokeWidth={iconStroke} color={colors.placeholder} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Find a hero" placeholderTextColor={colors.placeholder} accessibilityLabel="Find a hero" autoCorrect={false} style={styles.input} />
      </View>
      <View style={styles.roles}>
        {tiles.map((r) => {
          const on = role === r.name;
          const Icon = roleIcon(r.icon);
          return (
            <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={r.name} accessibilityState={{ selected: on }} onPress={() => setRole(on ? null : r.name)}
              style={[styles.role, on && { backgroundColor: roleFill(r.name, r.color) }]}>
              <Icon size={iconSize.lg} strokeWidth={iconStroke} color={on ? colors.onColor : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={[styles.top, { width: width + space.edge * 2 - 12 }]}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
        <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
          Heroes
        </Text>
        <IconButton icon={Backpack} label="Items" onPress={() => router.push(guideHref.items)} />
        <IconButton icon={Hexagon} label="Emblems" onPress={() => router.push(guideHref.emblems)} />
      </View>
      <FlatList
        key={columns}
        data={shown}
        numColumns={columns}
        keyExtractor={(e) => String(e.hero.id)}
        keyboardShouldPersistTaps="handled"
        columnWrapperStyle={styles.rowGap}
        contentContainerStyle={{ paddingHorizontal: side, paddingBottom: insets.bottom + space.section + space.md, gap: 14 }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          entries.length === 0 ? (
            <EmptyState icon={SearchX} title="No hero details yet" body="They arrive with the next hero sync." />
          ) : (
            <EmptyState icon={SearchX} title="No hero by that name" />
          )
        }
        renderItem={({ item }) => <HeroCell hero={item.hero} size={cell} onPress={() => router.push(guideHref.hero(item.hero.id))} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  top: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: space.touch },
  header: { gap: GAP, paddingTop: space.xs, paddingBottom: space.xs },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 44, paddingHorizontal: space.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  input: { flex: 1, height: 44, padding: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  roles: { flexDirection: 'row', gap: space.sm },
  role: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  rowGap: { gap: GAP },
});
