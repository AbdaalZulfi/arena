import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';

import { COINS } from '@/src/games/mlbb/stats/RoleCoins';
import { colors, fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

export interface RoleShare {
  name: string;
  icon?: string | null;
  color?: string | null;
  played: number;
  wins: number;
}

const COIN = 58;
const LABEL_W = 72;
/** The coin with the win rate under it. */
const LABEL_H = COIN + 24;

/**
 * A player's roles as a radar (owner 2026-12-19: "a circle type thing, where on each edge we have the
 * roles ... if it all spans out, he's really good at everything"). One spoke a role, in the league's order;
 * the amber shape reaches along each as far as their win rate in that role. The edge is every game won, the
 * line in the middle half of them. At each spoke's end is the role's gold coin, the same as in Best in each
 * role (2027-01-02), with the win rate under it; a role they haven't played is faint and counts as nothing.
 * Needs three roles to be a shape.
 */
export function RoleRadar({ roles, width }: { roles: RoleShare[]; width: number }) {
  const n = roles.length;
  if (n < 3 || width <= 0) return null;
  // As far out as the coins at the sides can stand.
  const out = (width - LABEL_W) / 2 / Math.cos(Math.PI / 6);
  const reach = Math.max(40, out - LABEL_H / 2 - 4);
  const height = Math.round(2 * out + LABEL_H);
  const point = (i: number, r: number): [number, number] => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [width / 2 + r * Math.cos(angle), height / 2 + r * Math.sin(angle)];
  };
  const share = (r: RoleShare) => (r.played ? r.wins / r.played : 0);
  const ring = (k: number) => roles.map((_, i) => point(i, reach * k).map((v) => v.toFixed(1)).join(',')).join(' ');
  // A sliver at the centre for a role without a win, so the shape stays a shape.
  const shape = roles.map((r, i) => point(i, reach * Math.max(0.04, share(r))).map((v) => v.toFixed(1)).join(',')).join(' ');
  const said = roles.map((r) => `${r.name} ${r.played ? `${Math.round(share(r) * 100)}%` : 'not played'}`).join(', ');
  return (
    <View style={[styles.root, { width, height }]} accessible accessibilityLabel={`Win rate by role: ${said}`}>
      <Svg width={width} height={height}>
        <Polygon points={ring(1)} fill={colors.surfaceRaised} stroke={colors.border} strokeWidth={1.5} strokeLinejoin="round" />
        {roles.map((r, i) => {
          const [x, y] = point(i, reach);
          return <Line key={r.name} x1={width / 2} y1={height / 2} x2={x} y2={y} stroke={colors.border} strokeWidth={1} />;
        })}
        <Polygon points={ring(0.5)} fill="none" stroke={colors.border} strokeWidth={1.5} strokeLinejoin="round" />
        <Polygon points={shape} fill={colors.winnerEdge} fillOpacity={0.34} stroke={colors.winnerEdge} strokeWidth={2.5} strokeLinejoin="round" />
        {roles.map((r, i) => {
          if (!r.played) return null;
          const [x, y] = point(i, reach * Math.max(0.04, share(r)));
          return <Circle key={r.name} cx={x} cy={y} r={4} fill={colors.winnerEdge} />;
        })}
      </Svg>
      {roles.map((r, i) => {
        const [x, y] = point(i, out);
        const coin = COINS[r.icon ?? ''];
        return (
          <View key={r.name} pointerEvents="none" style={[styles.label, { left: x - LABEL_W / 2, top: y - LABEL_H / 2 }]}>
            {coin ? <Image source={coin} fadeDuration={0} style={[styles.coin, !r.played && styles.open]} /> : <Text variant="small" numberOfLines={1}>{r.name}</Text>}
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
  root: { alignSelf: 'center', marginTop: 12 },
  label: { position: 'absolute', width: LABEL_W, height: LABEL_H, alignItems: 'center', justifyContent: 'center' },
  coin: { width: COIN, height: COIN },
  open: { opacity: 0.35 },
  pct: { fontFamily: fonts.display, fontSize: 21, lineHeight: 22, paddingTop: 2 },
});
