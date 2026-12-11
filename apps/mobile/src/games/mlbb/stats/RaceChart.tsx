import type { Race } from '@arena/shared';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { colors, series, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const HEIGHT = 180;
const PAD = { l: 4, r: 6, t: 10, b: 10 };

interface Props {
  race: Race;
  /** League member order: decides each player's colour, so it never changes with rank. */
  memberIds: number[];
  /** Standings order: the leader's line is drawn on top, readouts list in this order. */
  standingIds: number[];
  nameOf: (id: number) => string;
}

const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');

/** A player's line colour: series slot by league order; past the palette, grey (PLAN.md 9.3). */
export function raceColour(memberIds: number[], id: number): string {
  const i = memberIds.indexOf(id);
  return i >= 0 && i < series.length ? series[i]! : colors.track;
}

/**
 * A smooth path through every point (monotone cubic, Fritsch–Carlson): it passes through the real
 * values and never overshoots them, so the curve is calmer than straight segments but still exact.
 */
function monotonePath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n < 2) return '';
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i += 1) d.push((ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!));
  m.push(d[0]!);
  for (let i = 1; i < n - 1; i += 1) m.push(d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2);
  m.push(d[n - 2]!);
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / d[i]!;
    const b = m[i + 1]! / d[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i]!;
      m[i + 1] = t * b * d[i]!;
    }
  }
  let p = `M${xs[0]!.toFixed(1)} ${ys[0]!.toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = (xs[i + 1]! - xs[i]!) / 3;
    p += ` C${(xs[i]! + h).toFixed(1)} ${(ys[i]! + m[i]! * h).toFixed(1)} ${(xs[i + 1]! - h).toFixed(1)} ${(ys[i + 1]! - m[i + 1]! * h).toFixed(1)} ${xs[i + 1]!.toFixed(1)} ${ys[i + 1]!.toFixed(1)}`;
  }
  return p;
}

/**
 * The season race (PLAN.md 8.4): every player's wins minus losses after each league match, one
 * smooth line per player in their series colour, the leader on top, across the full width with
 * only a hairline at zero. Who's who sits in one row under the plot (colour dot, name, score in
 * text colours); touching the plot moves a marker and that row shows everyone at that match.
 * Nothing reflows while scrubbing: the match label has its own line above the plot, the names keep
 * the standings order and only their numbers change (fixed width). The touch is measured from the
 * plot's own left edge (on web, locationX is relative to whichever SVG line is under the finger), and
 * a vertical drag hands the touch back to the page scroll.
 */
export function RaceChart({ race, memberIds, standingIds, nameOf }: Props) {
  const [width, setWidth] = useState<number>(0);
  const [active, setActive] = useState<number | null>(null);
  const plotRef = useRef<ComponentRef<typeof View>>(null);
  const left = useRef<number>(0);
  const steps = race.matchNos.length;

  const valueAt = (id: number, i: number) => race.series.get(id)?.[i] ?? 0;
  const all = standingIds.flatMap((id) => race.series.get(id) ?? []);
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const plotW = Math.max(1, width - PAD.l - PAD.r);
  const plotB = HEIGHT - PAD.b;
  const x = (i: number) => PAD.l + (i * plotW) / Math.max(1, steps);
  const y = (v: number) => PAD.t + ((hi - v) * (plotB - PAD.t)) / (hi - lo || 1);
  const xs = Array.from({ length: steps + 1 }, (_, i) => x(i));
  const curve = (id: number) => monotonePath(xs, (race.series.get(id) ?? []).map(y));

  const pickAt = (pageX: number) => {
    const i = Math.round(((pageX - left.current - PAD.l) / plotW) * steps);
    const next = Math.max(1, Math.min(steps, i));
    setActive((cur) => (cur === next ? cur : next));
  };
  const grant = (e: GestureResponderEvent) => {
    const pageX = e.nativeEvent.pageX;
    plotRef.current?.measure((_x: number, _y: number, _w: number, _h: number, px: number) => {
      left.current = px;
      pickAt(pageX);
    });
  };
  const move = (e: GestureResponderEvent) => pickAt(e.nativeEvent.pageX);

  const at = active ?? steps;
  const legend = standingIds;
  const drawOrder = [...standingIds].reverse();

  return (
    <View style={styles.root}>
      <Text variant="small" muted numeric style={styles.at} accessibilityLiveRegion="polite">
        {active !== null ? `Match ${race.matchNos[active - 1]}` : `After ${steps} ${steps === 1 ? 'match' : 'matches'}`}
      </Text>
      <View
        ref={plotRef}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Season race, wins minus losses after ${steps} matches: ${legend
          .map((id) => `${nameOf(id)} ${signed(valueAt(id, steps))}`)
          .join(', ')}`}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={grant}
        onResponderMove={move}
        onResponderRelease={() => setActive(null)}
        onResponderTerminate={() => setActive(null)}
        style={styles.plot}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Line x1={PAD.l} x2={x(steps)} y1={y(0)} y2={y(0)} stroke={colors.border} strokeWidth={1} />
            {active !== null && <Line x1={x(active)} x2={x(active)} y1={0} y2={HEIGHT} stroke={colors.track} strokeWidth={1} />}
            {drawOrder.map((id) => (
              <Path key={id} d={curve(id)} fill="none" stroke={raceColour(memberIds, id)} strokeWidth={1.75} strokeLinecap="round" />
            ))}
            {drawOrder.map((id) => (
              <Circle key={`dot-${id}`} cx={x(at)} cy={y(valueAt(id, at))} r={3.5} fill={raceColour(memberIds, id)} stroke={colors.surface} strokeWidth={2} />
            ))}
          </Svg>
        )}
      </View>

      <View style={styles.legend}>
        {legend.map((id) => (
          <View key={id} style={styles.item}>
            <View style={[styles.swatch, { backgroundColor: raceColour(memberIds, id) }]} />
            <Text variant="label">{nameOf(id)}</Text>
            <Text variant="label" numeric muted style={styles.value}>
              {signed(valueAt(id, at))}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.sm },
  at: { textAlign: 'right' },
  plot: { height: HEIGHT, touchAction: 'pan-y' } as object,
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, rowGap: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { minWidth: 28 },
  swatch: { width: 8, height: 8, borderRadius: 4 },
});
