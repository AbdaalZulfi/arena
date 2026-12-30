import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SeasonSelect } from '@/src/core/league/SeasonPicker';
import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { colors, iconStroke, radius, roleLine, space, onFill } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Field } from '@/src/ui/Field';
import { Sheet } from '@/src/ui/Sheet';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/**
 * History filters (PLAN.md 8.5): one or two players, the round's role, a hero on either side, and
 * the result for one of the picked players.
 */
export interface HistoryFilter {
  /** One player: their matches. Two: only matches between them. */
  players: number[];
  role: string | null;
  heroId: number | null;
  /** Won or lost, for one of the picked players. Cleared when the players change. */
  result: { playerId: number; won: boolean } | null;
}

export const NO_FILTER: HistoryFilter = { players: [], role: null, heroId: null, result: null };

export function filterCount(f: HistoryFilter): number {
  return f.players.length + (f.role ? 1 : 0) + (f.heroId !== null ? 1 : 0) + (f.result ? 1 : 0);
}

/** The filter without one player (and without a result that was theirs). */
export function withoutPlayer(f: HistoryFilter, id: number): HistoryFilter {
  return { ...f, players: f.players.filter((p) => p !== id), result: f.result?.playerId === id ? null : f.result };
}

export function applyFilter(matches: MlbbMatch[], f: HistoryFilter): MlbbMatch[] {
  if (filterCount(f) === 0) return matches;
  return matches.filter(
    (m) =>
      f.players.every((id) => m.player1Id === id || m.player2Id === id) &&
      (f.role === null || m.role === f.role) &&
      (f.heroId === null || m.character1Id === f.heroId || m.character2Id === f.heroId) &&
      (f.result === null || (m.winnerId === f.result.playerId) === f.result.won),
  );
}

interface SheetProps {
  ref: RefObject<BottomSheetModal | null>;
  boot: MlbbBootstrap;
  filter: HistoryFilter;
  onChange: (f: HistoryFilter) => void;
  /** Matches the current filter leaves, for the button. */
  count: number;
  /** The season on screen. Not one of the filters: clearing them keeps it. */
  seasonId: number | null;
  onSeason: (seasonId: number) => void;
}

/** The filter sheet: changes apply as you tap; the button just closes it. */
export function HistoryFilterSheet({ ref, boot, filter, onChange, count, seasonId, onSeason }: SheetProps) {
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
    onChange({ ...filter, players, result: null });
  };
  const nameOf = (id: number) => members.find((m) => m.userId === id)?.name ?? 'Player';
  const isResult = (playerId: number, won: boolean) => filter.result?.playerId === playerId && filter.result.won === won;
  const toggleResult = (playerId: number, won: boolean) =>
    onChange({ ...filter, result: isResult(playerId, won) ? null : { playerId, won } });
  // One player: did they win or lose. Two: which of them won.
  const resultChoices: { playerId: number; won: boolean; label: string }[] =
    filter.players.length === 1
      ? [
          { playerId: filter.players[0]!, won: true, label: 'Won' },
          { playerId: filter.players[0]!, won: false, label: 'Lost' },
        ]
      : filter.players.map((id) => ({ playerId: id, won: true, label: `${nameOf(id)} won` }));

  return (
    <Sheet ref={ref} title="Filter matches" tallWhenSmall>
      {boot.core.seasons.length > 1 && (
        <>
          <Text variant="label" muted>
            Season
          </Text>
          <SeasonSelect seasons={boot.core.seasons} selectedId={seasonId} onSelect={onSeason} />
        </>
      )}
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
        Result
      </Text>
      {resultChoices.length > 0 ? (
        <View style={styles.chips}>
          {resultChoices.map((c) => (
            <Chip key={`${c.playerId}-${c.won}`} label={c.label} on={isResult(c.playerId, c.won)} onPress={() => toggleResult(c.playerId, c.won)} />
          ))}
        </View>
      ) : (
        <Text variant="small" muted>
          Pick a player to see only their wins or losses.
        </Text>
      )}

      <View style={styles.labelRow}>
        <Text variant="label" muted>
          Round
        </Text>
        <Text variant="label" muted={filter.role === null}>
          {filter.role ?? 'Any'}
        </Text>
      </View>
      <View style={styles.roles} accessibilityRole="radiogroup">
        {roles.map((r) => {
          const Icon = roleIcon(r.icon);
          const fill = roleFill(r.name, r.color);
          const on = filter.role === r.name;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${r.name} round`}
              hitSlop={4}
              onPress={() => onChange({ ...filter, role: on ? null : r.name })}
              style={({ pressed }) => [styles.role, on && { backgroundColor: fill, borderColor: fill }, pressed && styles.rolePressed]}>
              <Icon size={20} strokeWidth={on ? 2.25 : iconStroke} color={on ? onFill(fill) : roleLine(fill)} />
            </Pressable>
          );
        })}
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
        <Button title={`Show ${count}`} onPress={() => ref.current?.dismiss()} />
        {filterCount(filter) > 0 && <Button title="Clear" kind="quiet" onPress={() => onChange(NO_FILTER)} />}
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
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  role: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  rolePressed: { opacity: 0.75 },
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
