import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';

import { colors, fonts, roleLine } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export interface RoleShare {
  name: string;
  icon?: string | null;
  color?: string | null;
  played: number;
  wins: number;
}

const LABEL_W = 56;
const LABEL_H = 50;

/**
 * A player's roles as a radar (owner 2026-12-19: "a circle type thing, where on each edge we have the
 * roles ... if it all spans out, he's really good at everything"). One spoke a role, in the league's order;
 * the amber shape reaches along each as far as their win rate in that role, the rings marking 25, 50, 75
 * and 100%. At each spoke's end stands the role's icon alone, in the role's own colour, with the win rate
 * under it: no name and nothing behind it ("just have the icons ... don't complicate, it needs to be
 * subtle"); a role they haven't played is greyed and counts as nothing. Needs three roles to be a shape.
 */
export function RoleRadar({ roles, size }: { roles: RoleShare[]; size: number }) {
  const n = roles.length;
  if (n < 3 || size <= 0) return null;
  const c = size / 2;
  // Room around the web for the labels.
  const reach = Math.max(40, size / 2 - 58);
  const point = (i: number, r: number): [number, number] => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [c + r * Math.cos(angle), c + r * Math.sin(angle)];
  };
  const share = (r: RoleShare) => (r.played ? r.wins / r.played : 0);
  const ring = (k: number) => roles.map((_, i) => point(i, reach * k).map((v) => v.toFixed(1)).join(',')).join(' ');
  // A sliver at the centre for a role without a win, so the shape stays a shape.
  const shape = roles.map((r, i) => point(i, reach * Math.max(0.04, share(r))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const said = roles.map((r) => `${r.name} ${r.played ? `${Math.round(share(r) * 100)}%` : 'not played'}`).join(', ');
  return (
    <View style={[styles.root, { width: size, height: size }]} accessible accessibilityLabel={`Win rate by role: ${said}`}>
      <Svg width={size} height={size}>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <Polygon key={k} points={ring(k)} fill="none" stroke={colors.border} strokeWidth={1} />
        ))}
        {roles.map((r, i) => {
          const [x, y] = point(i, reach);
          return <Line key={r.name} x1={c} y1={c} x2={x} y2={y} stroke={colors.border} strokeWidth={1} />;
        })}
        <Polygon points={shape} fill={colors.winner} fillOpacity={0.24} stroke={colors.winnerEdge} strokeWidth={2} strokeLinejoin="round" />
        {roles.map((r, i) => {
          if (!r.played) return null;
          const [x, y] = point(i, reach * Math.max(0.04, share(r)));
          return <Circle key={r.name} cx={x} cy={y} r={3.5} fill={colors.winnerEdge} />;
        })}
      </Svg>
      {roles.map((r, i) => {
        const [x, y] = point(i, reach + 32);
        const Icon = roleIcon(r.icon);
        return (
          <View key={r.name} pointerEvents="none" style={[styles.label, { left: x - LABEL_W / 2, top: y - LABEL_H / 2 }]}>
            <Icon size={26} strokeWidth={2} color={r.played ? roleLine(roleFill(r.name, r.color)) : colors.textMuted} />
            <Text fixed style={styles.pct} color={r.played ? colors.text : colors.textMuted}>
              {r.played ? `${Math.round(share(r) * 100)}%` : '–'}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'center' },
  label: { position: 'absolute', width: LABEL_W, height: LABEL_H, alignItems: 'center', justifyContent: 'center' },
  pct: { fontFamily: fonts.display, fontSize: 18, lineHeight: 20, paddingTop: 3 },
});
