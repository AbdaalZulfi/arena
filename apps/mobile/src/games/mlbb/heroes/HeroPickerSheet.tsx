import {
  BottomSheetBackdrop,
  BottomSheetFlatList,
  BottomSheetModal,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { Search, SearchX, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useScaled } from '@/src/theme/scale';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { SheetTextInput, type SheetTextInputRef } from '@/src/ui/SheetTextInput';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { useSheetSide } from '@/src/ui/Sheet';
import { useSheetBack } from '@/src/ui/back';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

const TILE = 64;
/** The round search button, and the height of the bar it stretches into. */
const PILL = 44;
const GAP = space.md;

interface Props {
  ref: Ref<BottomSheetModal>;
  heroes: Hero[];
  roles: Role[];
  /** The round's role: the only heroes shown until you search. Null: every hero (picking a face). */
  roundRole: string | null;
  playerName: string;
  /** The heading; default "Hero for <playerName>". */
  title?: string;
  /** The line under the heading when there's no round (default "All heroes"). */
  subtitle?: string;
  selectedId: number | null;
  onPick: (hero: Hero) => void;
  /** After the sheet has fully closed (used to open it again for the other player). */
  onDismissed?: () => void;
}

/**
 * The hero picker (PLAN.md 8.3): the heroes of the round's role (either of a hero's two roles; no role tabs) and a search
 * across all heroes. The search is a round icon in the header; tapping it stretches it into a fully rounded bar
 * across the header while the title and the close icon fade, and focuses it (inside the tap, so iPhone Safari raises
 * the keyboard). The x at the bar's right end clears it and shrinks it back. At the top, the keyboard never covers
 * it. Reduce Motion: no animation. Deliberately shows no pick history or win rates.
 */
export function HeroPickerSheet({ ref, heroes, roles, roundRole, playerName, title, subtitle, selectedId, onPick, onDismissed }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const side = useSheetSide();
  const [query, setQuery] = useState<string>('');
  const searchSize = useScaled(15);
  const [focused, setFocused] = useState<boolean>(false);
  const [searching, setSearching] = useState<boolean>(false);
  const [barWidth, setBarWidth] = useState<number>(0);
  const input = useRef<SheetTextInputRef>(null);
  const reduceMotion = useReducedMotion();
  const open = useSharedValue<number>(0);
  useEffect(() => {
    open.value = reduceMotion ? (searching ? 1 : 0) : withTiming(searching ? 1 : 0, { duration: 220 });
  }, [searching, reduceMotion, open]);
  const pill = useAnimatedStyle(() => ({
    width: interpolate(open.value, [0, 1], [PILL, Math.max(PILL, barWidth)]),
    right: interpolate(open.value, [0, 1], [PILL + space.xs, 0]),
  }));
  const fadeOut = useAnimatedStyle(() => ({ opacity: 1 - open.value }));
  const fadeIn = useAnimatedStyle(() => ({ opacity: open.value }));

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
    if (!roundRole) return active;
    // A hero can have two roles (Moonton's data): it's offered in a round of either.
    return active.filter((h) => h.primaryRole === roundRole || h.secondaryRole === roundRole);
  }, [active, roundRole, query]);

  // Fixed columns with an even gap, so a short last row lines up from the left (not spread out).
  // On tablets and desktops the sheet is at most 560 wide (useSheetSide).
  const available = (side ? Math.min(width, 560) : width) - space.edge * 2;
  const columns = Math.max(4, Math.floor((available + GAP) / (TILE + 16 + GAP)));
  const cellWidth = Math.floor((available - GAP * (columns - 1)) / columns);
  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const pick = (hero: Hero) => {
    onPick(hero);
    close();
  };
  const startSearch = () => {
    setSearching(true);
    input.current?.focus();
  };
  const endSearch = () => {
    input.current?.blur();
    setQuery('');
    setSearching(false);
  };

  const back = useSheetBack(close, {
    onDismiss: () => {
      endSearch();
      onDismissed?.();
    },
  });

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );
  const round = roundRole ? style(roundRole) : null;
  const RoundIcon = round ? roleIcon(round.icon) : null;

  return (
    <BottomSheetModal
      style={side}
      ref={ref}
      snapPoints={['88%']}
      enableDynamicSizing={false}
      // Opened from Face-off or from inside the History edit sheet: stack on top, keep that one open.
      stackBehavior="push"
      backdropComponent={backdrop}
      {...back}
      // Search sits at the top, so the keyboard never covers it (Gorhom moves sheets for the
      // keyboard only in the phone app; in a browser nothing would). The sheet stays put while typing.
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        <View style={styles.bar} onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}>
          <Animated.View style={[styles.flex, fadeOut]} pointerEvents={searching ? 'none' : 'auto'}>
            <Text variant="heading" numberOfLines={1}>
              {title ?? `Hero for ${playerName}`}
            </Text>
            {round && RoundIcon ? (
              <View style={styles.roundLine}>
                <RoundIcon size={iconSize.sm} strokeWidth={iconStroke} color={roleLine(round.fill)} />
                <Text variant="label" color={roleLine(round.fill)}>
                  {roundRole} heroes
                </Text>
              </View>
            ) : (
              <Text variant="label" muted>
                {subtitle ?? 'All heroes'}
              </Text>
            )}
          </Animated.View>
          <View style={styles.pillSlot} />
          <Animated.View style={fadeOut} pointerEvents={searching ? 'none' : 'auto'}>
            <IconButton icon={X} label="Close" onPress={close} />
          </Animated.View>

          <Animated.View style={[styles.pill, focused && styles.pillFocused, pill]}>
            <View style={styles.pillIcon} pointerEvents="none">
              <Search size={iconSize.md} strokeWidth={iconStroke} color={searching ? colors.textMuted : colors.text} />
            </View>
            <Animated.View style={[styles.pillInput, { width: Math.max(0, barWidth - PILL * 2) }, fadeIn]} pointerEvents={searching ? 'auto' : 'none'}>
              <SheetTextInput
                ref={input}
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
            </Animated.View>
            {searching ? (
              <Animated.View style={[styles.pillEnd, fadeIn]}>
                <IconButton icon={X} label="Close search" onPress={endSearch} />
              </Animated.View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Search all heroes" onPress={startSearch} style={StyleSheet.absoluteFill} />
            )}
          </Animated.View>
        </View>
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
          // In a round, every tile wears the round's role, so no corner badge (user request 2026-12-17: the
          // title already says it); search results wear the hero's main role and its badge.
          const s = style(query.trim() || !roundRole ? item.primaryRole : roundRole);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.secondaryRole ? `${item.primaryRole} and ${item.secondaryRole}` : item.primaryRole}`}
              accessibilityState={{ selected: item.id === selectedId }}
              onPress={() => pick(item)}
              style={[styles.cell, { width: cellWidth }]}>
              <HeroTile name={item.name} fill={s.fill} icon={s.icon} size={TILE} selected={item.id === selectedId} portraitId={item.hasPortrait ? item.id : null} bare={!query.trim() && !!roundRole} />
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
  header: { paddingLeft: space.edge, paddingRight: space.sm, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  // One height for both states, so nothing below moves when the search opens.
  bar: { height: 52, flexDirection: 'row', alignItems: 'center' },
  pillSlot: { width: PILL + space.xs },
  pill: {
    position: 'absolute',
    height: PILL,
    borderRadius: PILL / 2,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillFocused: { borderColor: colors.text },
  pillIcon: { position: 'absolute', left: 0, top: 0, bottom: 0, width: PILL - 2, alignItems: 'center', justifyContent: 'center' },
  pillInput: { position: 'absolute', left: PILL - 8, top: 0, bottom: 0, justifyContent: 'center' },
  pillEnd: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  roundLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  grid: { paddingHorizontal: space.edge, paddingTop: space.md, gap: GAP },
  gridRow: { justifyContent: 'flex-start', gap: GAP },
  cell: { alignItems: 'center', gap: space.xs },
  cellName: { textAlign: 'center' },
  empty: { textAlign: 'center', paddingVertical: space.section },
  // outlineStyle: the browser's own focus ring; the box's border shows focus instead.
  searchInput: { height: PILL - 2, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  flex: { flex: 1 },
});
