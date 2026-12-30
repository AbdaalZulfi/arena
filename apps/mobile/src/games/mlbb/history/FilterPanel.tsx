import { Check, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SeasonSelect } from '@/src/core/league/SeasonPicker';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { NO_FILTER, filterCount, type HistoryFilter } from '@/src/games/mlbb/history/HistoryFilter';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space, onFill } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import type { PressState } from '@/src/ui/pressState';

interface Props {
  boot: MlbbBootstrap;
  filter: HistoryFilter;
  onChange: (f: HistoryFilter) => void;
  /** The season on screen. Not one of the filters: clearing them keeps it. */
  seasonId: number | null;
  onSeason: (seasonId: number) => void;
}

/**
 * History's filters on tablets and desktops, inside the side panel the filter button opens (owner
 * 2026-12-19: not a column on the page), drawn like the spin setup panel. The same filter the sheet edits
 * (HistoryFilter), after the season: a row for each player (one: their matches; two: only between them), the result once a
 * player is picked, the round's role as tiles three a row, and a hero. Changes apply at once.
 */
export function FilterPanel({ boot, filter, onChange, seasonId, onSeason }: Props) {
  const [query, setQuery] = useState<string>('');
  const members = useMemo(() => [...boot.core.members].filter((m) => m.active).sort((a, b) => a.sortOrder - b.sortOrder), [boot.core.members]);
  const roles = boot.roles.filter((r) => r.active);
  const hero = boot.heroes.find((h) => h.id === filter.heroId) ?? null;
  const q = query.trim().toLowerCase();
  const found = q ? boot.heroes.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 6) : [];
  const nameOf = (id: number) => members.find((m) => m.userId === id)?.name ?? 'Player';
  // Three tiles a row; a short last row keeps its tiles the same width.
  const roleRows: ((typeof roles)[number] | null)[][] = [];
  for (let i = 0; i < roles.length; i += 3) {
    const row: ((typeof roles)[number] | null)[] = roles.slice(i, i + 3);
    while (row.length < 3) row.push(null);
    roleRows.push(row);
  }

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
      {boot.core.seasons.length > 1 && (
        <View style={styles.group}>
          <Text variant="heading" style={styles.title}>
            Season
          </Text>
          <SeasonSelect seasons={boot.core.seasons} selectedId={seasonId} onSelect={onSeason} />
        </View>
      )}

      <View style={styles.group}>
        <Text variant="heading" style={styles.title}>
          Player
        </Text>
        <View>
          {members.map((m) => {
            const on = filter.players.includes(m.userId);
            const dim = filter.players.length > 0 && !on;
            return (
              <Pressable
                key={m.userId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={m.name}
                onPress={() => togglePlayer(m.userId)}
                style={({ pressed }) => [styles.player, pressed && styles.pressed]}>
                <View style={dim && styles.faceOff}>
                  <PlayerFace userId={m.userId} name={m.name} size={44} />
                </View>
                <Text variant="subheading" numberOfLines={1} muted={dim} style={styles.flex}>
                  {m.name}
                </Text>
                {on && <Check size={iconSize.md} strokeWidth={2.25} color={colors.text} />}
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
        <Text variant="heading" style={styles.title}>
          Round
        </Text>
        <View style={styles.roles} accessibilityRole="radiogroup">
          {roleRows.map((row, ri) => (
            <View key={ri} style={styles.roleRow}>
              {row.map((r, ci) => {
                if (!r) return <View key={`gap${ci}`} style={styles.flex} />;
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
                    style={({ pressed }) => [styles.tile, styles.roleTile, on && { backgroundColor: fill, borderColor: 'transparent' }, pressed && styles.pressed]}>
                    <Icon size={22} strokeWidth={on ? 2.25 : iconStroke} color={on ? onFill(fill) : roleLine(fill)} />
                    <Text variant="label" numberOfLines={1} color={on ? onFill(fill) : colors.textMuted} style={styles.roleName}>
                      {r.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.group}>
        <Text variant="heading" style={styles.title}>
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
  root: { gap: space.section, paddingBottom: space.section },
  group: { gap: space.sm },
  title: { fontSize: 20, lineHeight: 26 },
  // A row a player: the others dim while any is picked, and the picked ones carry a tick.
  player: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 60 },
  faceOff: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
  results: { flexDirection: 'row', gap: space.sm },
  roles: { gap: space.sm },
  roleRow: { flexDirection: 'row', gap: space.sm },
  // On the panel's own surface: an outline until it's picked.
  tile: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  roleTile: { flex: 1, height: 76, gap: 7, paddingHorizontal: space.xs },
  roleName: { fontFamily: fonts.bold },
  tileOn: { backgroundColor: colors.text, borderColor: 'transparent' },
  result: { flex: 1, minHeight: space.touch, paddingHorizontal: space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  picked: { paddingRight: 0 },
  input: { flex: 1, minWidth: 0, minHeight: 44, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  found: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.sm, borderRadius: radius.control },
  foundOn: { backgroundColor: colors.surfaceRaised },
  clear: { alignSelf: 'flex-start', minHeight: space.touch, justifyContent: 'center' },
  flex: { flex: 1 },
});
