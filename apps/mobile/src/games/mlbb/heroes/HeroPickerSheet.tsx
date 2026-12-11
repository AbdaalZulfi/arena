import {
  BottomSheetBackdrop,
  BottomSheetFlatList,
  BottomSheetModal,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { ArrowLeft, Search, SearchX, X } from 'lucide-react-native';
import { useCallback, useMemo, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useScaled } from '@/src/theme/scale';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { SheetTextInput } from '@/src/ui/SheetTextInput';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

const TILE = 64;
const GAP = space.md;

interface Props {
  ref: Ref<BottomSheetModal>;
  heroes: Hero[];
  roles: Role[];
  /** The round's role: the only heroes shown until you search. */
  roundRole: string;
  playerName: string;
  selectedId: number | null;
  onPick: (hero: Hero) => void;
  /** After the sheet has fully closed (used to open it again for the other player). */
  onDismissed?: () => void;
}

/**
 * The hero picker (PLAN.md 8.3): the heroes of the round's role (either of a hero's two roles; no role tabs) and a search
 * across all heroes. The search hides behind an icon in the header; tapping it grows the box across the header (the
 * title steps aside) with the keyboard up, so the keyboard can never cover it. The back arrow closes the search and
 * clears it. Deliberately shows no pick history or win rates.
 */
export function HeroPickerSheet({ ref, heroes, roles, roundRole, playerName, selectedId, onPick, onDismissed }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState<string>('');
  const searchSize = useScaled(15);
  const [focused, setFocused] = useState<boolean>(false);
  const [searching, setSearching] = useState<boolean>(false);

  const style = useCallback(
    (roleName: string) => {
      const role = roles.find((r) => r.name === roleName);
      return { fill: roleFill(roleName, role?.color), icon: role?.icon ?? null };
    },
    [roles],
  );

  const active = useMemo(() => heroes.filter((h) => h.active), [heroes]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return active.filter((h) => h.name.toLowerCase().includes(q));
    // A hero can have two roles (Moonton's data): it's offered in a round of either.
    return active.filter((h) => h.primaryRole === roundRole || h.secondaryRole === roundRole);
  }, [active, roundRole, query]);

  // Fixed columns with an even gap, so a short last row lines up from the left (not spread out).
  const available = width - space.edge * 2;
  const columns = Math.max(4, Math.floor((available + GAP) / (TILE + 16 + GAP)));
  const cellWidth = Math.floor((available - GAP * (columns - 1)) / columns);
  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const pick = (hero: Hero) => {
    onPick(hero);
    close();
  };
  const endSearch = () => {
    setQuery('');
    setSearching(false);
  };

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );
  const round = style(roundRole);
  const RoundIcon = roleIcon(round.icon);

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={['88%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      onDismiss={() => {
        endSearch();
        onDismissed?.();
      }}
      // Search sits at the top, so the keyboard never covers it (Gorhom moves sheets for the
      // keyboard only in the phone app; in a browser nothing would). The sheet stays put while typing.
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        {searching ? (
          <Animated.View entering={FadeIn.duration(150)} style={styles.searchRow}>
            <IconButton icon={ArrowLeft} label="Close search" onPress={endSearch} />
            <View style={[styles.search, focused && styles.searchFocused]}>
              <Search size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
              <SheetTextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                placeholder="Search all heroes"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Search all heroes"
                autoCorrect={false}
                returnKeyType="search"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                style={[styles.searchInput, { fontSize: searchSize }]}
              />
              {query.length > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery('')} style={styles.clear}>
                  <X size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(150)} style={styles.titleRow}>
            <View style={styles.flex}>
              <Text variant="heading" numberOfLines={1}>
                Hero for {playerName}
              </Text>
              <View style={styles.roundLine}>
                <RoundIcon size={iconSize.sm} strokeWidth={iconStroke} color={roleLine(round.fill)} />
                <Text variant="label" color={roleLine(round.fill)}>
                  {roundRole} heroes
                </Text>
              </View>
            </View>
            <IconButton icon={Search} label="Search all heroes" onPress={() => setSearching(true)} />
            <IconButton icon={X} label="Close" onPress={close} />
          </Animated.View>
        )}
      </View>

      <BottomSheetFlatList
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={shown}
        key={columns}
        numColumns={columns}
        keyExtractor={(h: Hero) => String(h.id)}
        contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + space.lg }]}
        columnWrapperStyle={styles.gridRow}
        ListEmptyComponent={
          <EmptyState icon={SearchX} title={`No hero called “${query.trim()}”`} body="Check the spelling." action={{ label: 'Clear search', onPress: () => setQuery('') }} />
        }
        renderItem={({ item }: { item: Hero }) => {
          // In a round, every tile wears the round's role; search results wear the hero's main role.
          const s = style(query.trim() ? item.primaryRole : roundRole);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.secondaryRole ? `${item.primaryRole} and ${item.secondaryRole}` : item.primaryRole}`}
              accessibilityState={{ selected: item.id === selectedId }}
              onPress={() => pick(item)}
              style={[styles.cell, { width: cellWidth }]}>
              <HeroTile name={item.name} fill={s.fill} icon={s.icon} size={TILE} selected={item.id === selectedId} portraitId={item.hasPortrait ? item.id : null} />
              <Text variant="small" numberOfLines={1} style={[styles.cellName, { maxWidth: cellWidth }]}>
                {item.name}
              </Text>
            </Pressable>
          );
        }}
      />

    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  // One height for both header states, so nothing below jumps when the search opens.
  header: { minHeight: 60, justifyContent: 'center', paddingLeft: space.edge, paddingRight: space.sm, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginLeft: -space.sm },
  clear: { padding: space.xs },
  roundLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  grid: { paddingHorizontal: space.edge, paddingTop: space.md, gap: GAP },
  gridRow: { justifyContent: 'flex-start', gap: GAP },
  cell: { alignItems: 'center', gap: space.xs },
  cellName: { textAlign: 'center' },
  empty: { textAlign: 'center', paddingVertical: space.section },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchFocused: { borderColor: colors.text },
  // outlineStyle: the browser's own focus ring; the box's border shows focus instead.
  searchInput: { flex: 1, minHeight: 44, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  flex: { flex: 1 },
});
