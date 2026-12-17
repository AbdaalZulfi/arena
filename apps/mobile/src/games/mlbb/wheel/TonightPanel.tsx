import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import type { Tonight, TonightChange } from '@/src/games/mlbb/wheel/useTonight';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import { Toggle } from '@/src/ui/Toggle';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

export interface TonightPlayer {
  id: number;
  name: string;
  /** Their face (faceOf), or null for initials. */
  hero: Hero | null;
}

interface Props {
  players: TonightPlayer[];
  /** The league's active roles, in wheel order. */
  roles: Role[];
  /** Every role, for the faces' role colours. */
  allRoles: Role[];
  tonight: Tonight;
  onChange: (change: TonightChange) => void;
  /** While the wheel turns. */
  disabled?: boolean;
  /** Portrait tablets: players and roles side by side under the wheel, fair draw across both. */
  split?: boolean;
}

/**
 * Spin setup on tablets and desktops (PLAN.md 8, "Tablets and desktops": Play's spin setup sits next
 * to the wheel). The same tonight state as the Spin setup sheet (8.1.1) with the same rules, but
 * each change applies at once, so there's no Done: with fewer than two players or no role the wheel
 * can't spin and the sheet's line says why.
 */
export function TonightPanel({ players, roles, allRoles, tonight, onChange, disabled, split }: Props) {
  // Each change flips the latest saved value, so quick taps in a row all count.
  const flip = (list: 'offPlayers' | 'offRoles', id: number) =>
    onChange((t) => ({ ...t, [list]: t[list].includes(id) ? t[list].filter((x) => x !== id) : [...t[list], id] }));

  const playersOn = players.filter((p) => !tonight.offPlayers.includes(p.id)).length;
  const rolesOn = roles.filter((r) => !tonight.offRoles.includes(r.id)).length;
  const valid = playersOn >= 2 && rolesOn >= 1;

  // Three tiles a row; a short last row keeps its tiles the same width.
  const rows: (Role | null)[][] = [];
  for (let i = 0; i < roles.length; i += 3) {
    const row: (Role | null)[] = roles.slice(i, i + 3);
    while (row.length < 3) row.push(null);
    rows.push(row);
  }

  return (
    <View style={styles.root}>
      <View style={[styles.columns, split && styles.split]}>
        <View style={split ? styles.flex : null}>
          <Text variant="heading" style={styles.title}>
            Playing tonight
          </Text>
          {players.map((p) => {
            const on = !tonight.offPlayers.includes(p.id);
            return (
              <View key={p.id} style={styles.player}>
                <View style={!on && styles.off}>
                  <PlayerFace name={p.name} hero={p.hero} roles={allRoles} size={44} />
                </View>
                <Text variant="subheading" numberOfLines={1} muted={!on} style={styles.flex}>
                  {p.name}
                </Text>
                <Toggle
                  accessibilityLabel={`${p.name} playing tonight`}
                  value={on}
                  disabled={disabled}
                  onValueChange={() => flip('offPlayers', p.id)}
                />
              </View>
            );
          })}
        </View>

        <View style={split ? styles.flex : null}>
          <Text variant="heading" style={styles.title}>
            On the wheel
          </Text>
          <View style={styles.tiles}>
            {rows.map((row, ri) => (
              <View key={ri} style={styles.tileRow}>
                {row.map((r, ci) => {
                  if (!r) return <View key={`gap${ci}`} style={styles.flex} />;
                  const on = !tonight.offRoles.includes(r.id);
                  const Icon = roleIcon(r.icon);
                  const fg = on ? colors.onColor : colors.textMuted;
                  return (
                    <Pressable
                      key={r.id}
                      accessibilityRole="switch"
                      accessibilityLabel={`${r.name} on the wheel tonight`}
                      accessibilityState={{ checked: on, disabled }}
                      disabled={disabled}
                      onPress={() => flip('offRoles', r.id)}
                      style={({ pressed }) => [
                        styles.tile,
                        on ? { backgroundColor: roleFill(r.name, r.color), borderColor: 'transparent' } : styles.tileOff,
                        pressed && styles.pressed,
                        disabled && styles.disabled,
                      ]}>
                      <Icon size={22} strokeWidth={iconStroke} color={fg} />
                      <Text variant="label" numberOfLines={1} color={fg} style={styles.tileName}>
                        {r.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.fair}>
        <Text variant="subheading" style={styles.flex}>
          Fair draw
        </Text>
        <Toggle accessibilityLabel="Fair draw" value={tonight.fair} disabled={disabled} onValueChange={(fair) => onChange((t) => ({ ...t, fair }))} />
      </View>
      {!valid && (
        <Text variant="label" muted>
          Pick at least two players and one role.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
  columns: { gap: space.section + space.xs },
  split: { flexDirection: 'row', gap: 36 },
  flex: { flex: 1 },
  title: { fontSize: 20, lineHeight: 26, marginBottom: space.sm },
  player: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 64 },
  off: { opacity: 0.4 },
  tiles: { gap: space.sm },
  tileRow: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    height: 76,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: space.xs,
  },
  tileOff: { borderColor: colors.border },
  tileName: { fontFamily: fonts.bold },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  fair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space.edge,
  },
});
