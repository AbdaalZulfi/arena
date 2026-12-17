import { Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { NO_FILTER, filterCount, type HistoryFilter } from '@/src/games/mlbb/history/HistoryFilter';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import type { PressState } from '@/src/ui/pressState';

interface Props {
  boot: MlbbBootstrap;
  filter: HistoryFilter;
  onChange: (f: HistoryFilter) => void;
  /** Under 1280 px the column is narrower (156 instead of 176). */
  slim: boolean;
}

/**
 * History's filters on a desktop (PLAN.md 8, "Tablets and desktops"): always in view on the left
 * instead of behind the filter button. The same filter the sheet edits (HistoryFilter): players as
 * their faces (one: their matches; two: only between them), the result once a player is picked, the
 * round's role as six tiles, and a hero. Changes apply at once.
 */
export function FilterPanel({ boot, filter, onChange, slim }: Props) {
  const [query, setQuery] = useState<string>('');
  const members = useMemo(() => [...boot.core.members].filter((m) => m.active).sort((a, b) => a.sortOrder - b.sortOrder), [boot.core.members]);
  const faces = useMemo(() => {
    const matches = asStats(boot.matches);
    return new Map(members.map((m) => [m.userId, faceOf(boot, matches, m.userId)]));
  }, [boot, members]);
  const roles = boot.roles.filter((r) => r.active);
  const hero = boot.heroes.find((h) => h.id === filter.heroId) ?? null;
  const q = query.trim().toLowerCase();
  const found = q ? boot.heroes.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 6) : [];
  const nameOf = (id: number) => members.find((m) => m.userId === id)?.name ?? 'Player';
  const face = slim ? 38 : 44;

  const togglePlayer = (id: number) => {
    const on = filter.players.includes(id);
    // At most two, like the sheet: a third replaces the earliest.
    const players = on ? filter.players.filter((p) => p !== id) : [...filter.players, id].slice(-2);
    onChange({ ...filter, players, result: null });
  };
  const isResult = (playerId: number, won: boolean) => filter.result?.playerId === playerId && filter.result.won === won;
  const results: { playerId: number; won: boolean; label: string }[] =
    filter.players.length === 1
      ? [
          { playerId: filter.players[0]!, won: true, label: 'Won' },
          { playerId: filter.players[0]!, won: false, label: 'Lost' },
        ]
      : filter.players.map((id) => ({ playerId: id, won: true, label: `${nameOf(id)} won` }));

  return (
    <View style={styles.root} accessibilityLabel="Filter matches">
      <View style={styles.group}>
        <Text variant="label" muted>
          Player
        </Text>
        <View style={styles.faces}>
          {members.map((m) => {
            const on = filter.players.includes(m.userId);
            return (
              <Pressable
                key={m.userId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={m.name}
                onPress={() => togglePlayer(m.userId)}
                style={({ pressed }) => [
                  styles.face,
                  on && styles.faceOn,
                  filter.players.length > 0 && !on && styles.faceOff,
                  pressed && styles.pressed,
                ]}>
                <PlayerFace name={m.name} hero={faces.get(m.userId) ?? null} roles={boot.roles} size={face} />
              </Pressable>
            );
          })}
        </View>
      </View>

      {results.length > 0 && (
        <View style={styles.group}>
          <Text variant="label" muted>
            Result
          </Text>
          <View style={styles.results} accessibilityRole="radiogroup">
            {results.map((r) => {
              const on = isResult(r.playerId, r.won);
              return (
                <Pressable
                  key={`${r.playerId}-${r.won}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={r.label}
                  onPress={() => onChange({ ...filter, result: on ? null : { playerId: r.playerId, won: r.won } })}
                  style={({ pressed }) => [styles.tile, styles.result, on && styles.tileOn, pressed && styles.pressed]}>
                  <Text variant="label" numberOfLines={1} color={on ? colors.onAccent : colors.text}>
                    {r.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.group}>
        <Text variant="label" muted>
          Round
        </Text>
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
                onPress={() => onChange({ ...filter, role: on ? null : r.name })}
                style={({ pressed }) => [styles.tile, { width: ((slim ? 156 : 176) - space.sm * 2) / 3, height: slim ? 46 : 52 }, on && { backgroundColor: fill }, pressed && styles.pressed]}>
                <Icon size={22} strokeWidth={on ? 2.25 : iconStroke} color={on ? colors.onColor : roleLine(fill)} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <Text variant="label" muted>
          Hero
        </Text>
        {hero ? (
          <View style={[styles.search, styles.picked]}>
            <HeroTile round name={hero.name} fill={roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color)} size={28} portraitId={hero.hasPortrait ? hero.id : null} />
            <Text numberOfLines={1} style={styles.flex}>
              {hero.name}
            </Text>
            <IconButton icon={X} label={`Remove filter ${hero.name}`} onPress={() => onChange({ ...filter, heroId: null })} color={colors.textMuted} />
          </View>
        ) : (
          <>
            <View style={styles.search}>
              <Search size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Any"
                placeholderTextColor={colors.placeholder}
                autoCorrect={false}
                accessibilityLabel="Find a hero"
                style={styles.input}
              />
            </View>
            {found.map((h) => (
              <Pressable
                key={h.id}
                accessibilityRole="button"
                accessibilityLabel={`Only matches with ${h.name}`}
                onPress={() => {
                  onChange({ ...filter, heroId: h.id });
                  setQuery('');
                }}
                style={({ pressed, hovered }: PressState) => [styles.found, (pressed || hovered) && styles.foundOn]}>
                <HeroTile round name={h.name} fill={roleFill(h.primaryRole, boot.roles.find((r) => r.name === h.primaryRole)?.color)} size={28} portraitId={h.hasPortrait ? h.id : null} />
                <Text numberOfLines={1} style={styles.flex}>
                  {h.name}
                </Text>
              </Pressable>
            ))}
          </>
        )}
      </View>

      {filterCount(filter) > 0 && (
        <Pressable accessibilityRole="button" onPress={() => onChange(NO_FILTER)} hitSlop={8} style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
          <Text variant="label">Clear filters</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 26, paddingBottom: space.section },
  group: { gap: space.sm + 2 },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // A ring that only shows on the picked faces; the others dim while any is picked.
  face: { padding: 2, borderRadius: radius.full, borderWidth: 2, borderColor: 'transparent' },
  faceOn: { borderColor: colors.text },
  faceOff: { opacity: 0.6 },
  pressed: { opacity: 0.75 },
  results: { flexDirection: 'row', gap: space.sm },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  tileOn: { backgroundColor: colors.text },
  result: { flex: 1, minHeight: space.touch, paddingHorizontal: space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  picked: { paddingRight: 0 },
  input: { flex: 1, minWidth: 0, minHeight: 44, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  found: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.sm, borderRadius: radius.control },
  foundOn: { backgroundColor: colors.surface },
  clear: { alignSelf: 'flex-start', minHeight: space.touch, justifyContent: 'center' },
  flex: { flex: 1 },
});
