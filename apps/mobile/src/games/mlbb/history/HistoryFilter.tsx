import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { colors, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Field } from '@/src/ui/Field';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/** History filters (PLAN.md 8.5): one or two players, the round's role, a hero on either side. */
export interface HistoryFilter {
  /** One player: their matches. Two: only matches between them. */
  players: number[];
  role: string | null;
  heroId: number | null;
}

export const NO_FILTER: HistoryFilter = { players: [], role: null, heroId: null };

export function filterCount(f: HistoryFilter): number {
  return f.players.length + (f.role ? 1 : 0) + (f.heroId !== null ? 1 : 0);
}

export function applyFilter(matches: MlbbMatch[], f: HistoryFilter): MlbbMatch[] {
  if (filterCount(f) === 0) return matches;
  return matches.filter(
    (m) =>
      f.players.every((id) => m.player1Id === id || m.player2Id === id) &&
      (f.role === null || m.role === f.role) &&
      (f.heroId === null || m.character1Id === f.heroId || m.character2Id === f.heroId),
  );
}

interface SheetProps {
  ref: RefObject<BottomSheetModal | null>;
  boot: MlbbBootstrap;
  filter: HistoryFilter;
  onChange: (f: HistoryFilter) => void;
  /** Matches the current filter leaves, for the button. */
  count: number;
}

/** The filter sheet: changes apply as you tap; the button just closes it. */
export function HistoryFilterSheet({ ref, boot, filter, onChange, count }: SheetProps) {
  const [heroQuery, setHeroQuery] = useState<string>('');
  const members = [...boot.core.members].filter((m) => m.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const roles = boot.roles.filter((r) => r.active);
  const hero = boot.heroes.find((h) => h.id === filter.heroId) ?? null;
  const q = heroQuery.trim().toLowerCase();
  const suggestions = q ? boot.heroes.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 8) : [];

  const togglePlayer = (id: number) => {
    const on = filter.players.includes(id);
    // Keep at most two: picking a third replaces the earliest.
    const players = on ? filter.players.filter((p) => p !== id) : [...filter.players, id].slice(-2);
    onChange({ ...filter, players });
  };

  return (
    <Sheet ref={ref} title="Filter matches" tallWhenSmall>
      <Text variant="label" muted>
        Players
      </Text>
      <View style={styles.chips}>
        {members.map((m) => (
          <Chip key={m.userId} label={m.name} on={filter.players.includes(m.userId)} onPress={() => togglePlayer(m.userId)} />
        ))}
      </View>
      <Text variant="small" muted>
        Pick two to see only their matches against each other.
      </Text>

      <Text variant="label" muted>
        Round
      </Text>
      <View style={styles.chips}>
        <Chip label="Any" on={filter.role === null} onPress={() => onChange({ ...filter, role: null })} />
        {roles.map((r) => (
          <Chip key={r.id} label={r.name} on={filter.role === r.name} onPress={() => onChange({ ...filter, role: filter.role === r.name ? null : r.name })} />
        ))}
      </View>

      <Text variant="label" muted>
        Hero
      </Text>
      {hero ? (
        <View style={styles.chips}>
          <ActiveChip label={hero.name} onRemove={() => onChange({ ...filter, heroId: null })} />
        </View>
      ) : (
        <>
          <Field inSheet label="Find a hero" value={heroQuery} onChangeText={setHeroQuery} placeholder="Esmeralda" autoCorrect={false} />
          {suggestions.length > 0 && (
            <View style={styles.chips}>
              {suggestions.map((h) => (
                <Chip
                  key={h.id}
                  label={h.name}
                  on={false}
                  onPress={() => {
                    onChange({ ...filter, heroId: h.id });
                    setHeroQuery('');
                  }}
                />
              ))}
            </View>
          )}
        </>
      )}

      <View style={styles.footer}>
        <Button title={count === 1 ? 'Show 1 match' : `Show ${count} matches`} onPress={() => ref.current?.dismiss()} />
        {filterCount(filter) > 0 && <Button title="Clear filters" kind="quiet" onPress={() => onChange(NO_FILTER)} />}
      </View>
    </Sheet>
  );
}

/** A filter that is on, with an x to remove it (sheet and the row under the header). */
export function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Remove filter ${label}`} onPress={onRemove} hitSlop={6} style={({ pressed }) => [styles.active, pressed && styles.pressed]}>
      <Text variant="label">{label}</Text>
      <X size={14} strokeWidth={iconStroke} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { gap: space.sm, marginTop: space.sm },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 32,
    paddingLeft: space.md,
    paddingRight: space.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.text,
    backgroundColor: colors.surfaceRaised,
  },
  pressed: { backgroundColor: colors.surface },
});
