import { useRouter } from 'expo-router';
import { Backpack, ChevronLeft, ChevronRight, Hexagon, Search, SearchX, Sparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import { HeroCell, guideHref, useBack, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

const GAP = 10;
const TILE = 80;

/**
 * The guide's way in (PLAN.md 8.9): every hero, found by name, with Items and Emblems behind two icons.
 * No role buttons (owner 2026-12-25: "I'll just search for a hero ... less clicky"). No pick counts or win rates here either: it teaches the game, it doesn't scout the league.
 */
export function HeroesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  const { pageWidth } = useLayout();
  // The list is as wide as the page, so its scrollbar (big screens) sits at the edge, not over the heroes.
  const side = Math.max(0, (pageWidth - width) / 2);
  const { entries, differences, credited } = useGuideData();
  const { me } = useSession();
  // How many things, not how many numbers: one item can differ in two.
  const differing = me?.role === 'ADMIN' ? new Set(differences.map((d) => d.thing.key)).size : 0;
  const [query, setQuery] = useState<string>('');
  const columns = Math.max(4, Math.floor((width + GAP) / (TILE + GAP)));
  const cell = Math.floor((width - GAP * (columns - 1)) / columns);
  const shown = useMemo<GuideEntry[]>(() => {
    const q = query.trim().toLowerCase();
    return q ? entries.filter((e) => e.hero.name.toLowerCase().includes(q)) : entries;
  }, [entries, query]);

  const header = (
    <View style={styles.header}>
      <View style={styles.search}>
        <Search size={iconSize.md} strokeWidth={iconStroke} color={colors.placeholder} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Find a hero" placeholderTextColor={colors.placeholder} accessibilityLabel="Find a hero" autoCorrect={false} style={styles.input} />
      </View>
      {differing > 0 && (
        <Pressable accessibilityRole="button" onPress={() => router.push(guideHref.differences)} style={({ pressed }) => [styles.differs, pressed && styles.pressed]}>
          <Text style={styles.flex}>{differing === 1 ? '1 item differs from the game' : `${differing} items differ from the game`}</Text>
          <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
        </Pressable>
      )}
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
        <IconButton icon={Sparkles} label="Battle spells" onPress={() => router.push(guideHref.spells)} />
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
        ListFooterComponent={
          credited ? (
            <Text variant="small" muted style={styles.credit}>
              Data from Rone Arena API. Game data © Moonton.
            </Text>
          ) : undefined
        }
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
  rowGap: { gap: GAP },
  differs: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { opacity: 0.7 },
  credit: { textAlign: 'center', paddingTop: space.lg },
});
