import { Search, SearchX, Shuffle, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import type { PressState } from '@/src/ui/pressState';
import { useKeyboardHeight } from '@/src/ui/useKeyboardHeight';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

const GAP = 10;

interface Props {
  heroes: Hero[];
  roles: Role[];
  /** The round's role: the only heroes shown until you search. */
  roundRole: string;
  playerName: string;
  selectedId: number | null;
  onPick: (hero: Hero) => void;
  onClose: () => void;
}

/**
 * The hero picker on tablets and desktops (PLAN.md 8.2, 8.3): a panel inside the half of the match it's
 * for, so the other player's half stays in view. The same rules as the sheet: the round's role (either
 * of a hero's roles), a search across every hero, a random pick; no pick history or win rates.
 */
export function HeroPickerPanel({ heroes, roles, roundRole, playerName, selectedId, onPick, onClose }: Props) {
  const [query, setQuery] = useState<string>('');
  const [width, setWidth] = useState<number>(0);
  // Room at the end of the grid for the keyboard, so every result can be scrolled above it.
  const keyboard = useKeyboardHeight();
  const active = useMemo(() => heroes.filter((h) => h.active), [heroes]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return active.filter((h) => h.name.toLowerCase().includes(q));
    return active.filter((h) => h.primaryRole === roundRole || h.secondaryRole === roundRole);
  }, [active, roundRole, query]);
  const fill = (name: string) => roleFill(name, roles.find((r) => r.name === name)?.color);
  const icon = (name: string) => roles.find((r) => r.name === name)?.icon ?? null;
  const columns = Math.max(3, Math.floor((width - space.lg * 2 + GAP) / (80 + GAP)));
  const cell = width > 0 ? Math.floor((width - space.lg * 2 - GAP * (columns - 1)) / columns) : 0;
  const random = () => {
    const pool = active.filter((h) => h.primaryRole === roundRole || h.secondaryRole === roundRole);
    const hero = pool[Math.floor(Math.random() * pool.length)];
    if (hero) onPick(hero);
  };

  return (
    <View style={styles.root} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel={`Hero for ${playerName}`}>
      <View style={styles.search}>
        <Search size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={`${roundRole} heroes, or search all`}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Search all heroes"
          autoCorrect={false}
          style={styles.input}
        />
        <IconButton icon={Shuffle} label={`Random ${roundRole} hero`} onPress={random} />
        <IconButton icon={X} label="Close" onPress={onClose} />
      </View>
      {/* A virtualised grid: only the rows on screen are drawn, not every hero at once. */}
      {cell > 0 && (
        <FlatList
          data={shown}
          key={columns}
          numColumns={columns}
          keyExtractor={(h) => String(h.id)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.grid, keyboard > 0 && { paddingBottom: keyboard }]}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          initialNumToRender={columns * 4}
          windowSize={5}
          ListEmptyComponent={
            <View style={styles.none}>
              <SearchX size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text muted>{query.trim() ? `No hero called “${query.trim()}”` : `No ${roundRole} heroes`}</Text>
            </View>
          }
          renderItem={({ item: h }) => {
            const role = query.trim() ? h.primaryRole : roundRole;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${h.name}, ${h.secondaryRole ? `${h.primaryRole} and ${h.secondaryRole}` : h.primaryRole}`}
                accessibilityState={{ selected: h.id === selectedId }}
                onPress={() => onPick(h)}
                style={({ hovered, pressed }: PressState) => [styles.cell, { width: cell }, (hovered || pressed) && styles.hover]}>
                <HeroTile name={h.name} fill={fill(role)} icon={icon(role)} size={cell} selected={h.id === selectedId} portraitId={h.hasPortrait ? h.id : null} bare={!query.trim()} />
                <Text variant="small" muted numberOfLines={1} style={styles.name}>
                  {h.name}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, marginTop: space.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, overflow: 'hidden' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 56, paddingLeft: space.lg, paddingRight: space.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  // outlineStyle: the browser's own focus ring; the field sits in a bordered bar already.
  input: { flex: 1, height: '100%', color: colors.text, fontFamily: fonts.regular, fontSize: 16, paddingHorizontal: space.sm, outlineStyle: 'none' } as object,
  grid: { padding: space.lg, gap: GAP },
  row: { gap: GAP },
  cell: { alignItems: 'center', gap: space.xs, borderRadius: radius.control },
  hover: { opacity: 0.8 },
  name: { textAlign: 'center', maxWidth: '100%' },
  none: { flex: 1, alignItems: 'center', gap: space.sm, paddingVertical: space.section },
});
