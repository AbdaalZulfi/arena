import { ChevronRight, Crown } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';

import type { Series, TableRow, Tournament } from '@/src/core/tournaments/api';
import { FACE_AT, Poster, POSTER_H, type FaceOf } from '@/src/core/tournaments/Poster';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { colors, fonts, iconStroke, radius, space, themeName } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const THRONE_H = 186;
const GAP = 52;
/** Every line: small dashes (user decision 2026-12-16). */
const DASH = [3, 5] as const;
const CAMP_H = 158;
/** Room on the right of a rung for the line of each player who enters higher up. */
const RAIL = 26;

/**
 * The Climb as a climb (user decision 2026-12-16: vertical, no tabs): the throne on top, the final under it,
 * the rungs, and everyone at base camp, by place. Each player's line runs up to the match they enter; a
 * winner's runs amber to the next one, and yours is the bright one. Lines still open flow upwards. It all follows the results.
 */
export function ClimbTower({ tournament: t, rungs, rows, leagueId, nameOf, scoreLabel, roles, face: Face, live, myId, onMatch, onTable }: {
  tournament: Tournament;
  rungs: Series[];
  /** The qualifier's table, first to last. */
  rows: TableRow[];
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  scoreLabel: string;
  roles: RoleLook[];
  face?: FaceOf;
  /** Series being played right now. */
  live: number[];
  /** Whose way up is drawn bright. */
  myId: number | null;
  /** Opens a finished match. */
  onMatch?: (s: Series) => void;
  onTable: () => void;
}) {
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const flow = useSharedValue<number>(0);
  useEffect(() => {
    if (!still) flow.value = withRepeat(withTiming(-2 * (DASH[0] + DASH[1]), { duration: 1300, easing: Easing.linear }), -1);
  }, [still, flow]);

  const W = width - space.edge * 2;
  const n = rungs.length;
  const qualifier = t.series.filter((s) => s.stage === 'qualifier');
  const hasCamp = qualifier.length > 0;
  const seeded = hasCamp && qualifier.every((s) => s.winnerId != null);
  const started = qualifier.some((s) => s.winnerId != null);

  // From the top: throne, final, ..., lowest rung, camp. Lower rungs leave room for the rails beside them.
  const rungW = (i: number) => W - RAIL * (n - 1 - i);
  const top = (i: number) => THRONE_H + GAP + (n - 1 - i) * (POSTER_H + GAP);
  const bottom = (i: number) => top(i) + POSTER_H;
  const campTop = bottom(0) + GAP;
  const height = hasCamp ? campTop + CAMP_H : bottom(0);

  const campers = rows.slice(0, n + 1).map((r, i) => ({ ...r, place: i + 1 })).reverse(); // last place on the left
  const campX = (j: number) => (W * (j + 0.5)) / (n + 1);

  const elbow = (x1: number, y1: number, x2: number, y2: number, turn: number) => {
    const dx = x2 - x1;
    if (Math.abs(dx) < 2) return `M${x1} ${y1} V${y2}`;
    const r = Math.min(8, Math.abs(dx) / 2);
    const d = Math.sign(dx);
    return `M${x1} ${y1} V${turn + r} Q${x1} ${turn} ${x1 + d * r} ${turn} H${x2 - d * r} Q${x2} ${turn} ${x2} ${turn - r} V${y2}`;
  };
  const lines: { key: string; d: string; kind: 'won' | 'set' | 'open'; step: number; mine: boolean }[] = [];
  if (hasCamp) {
    campers.forEach((c, j) => {
      const rung = Math.max(0, j - 1);
      const x = j === 0 ? rungW(0) * FACE_AT.left : j === 1 ? rungW(0) * FACE_AT.right : rungW(rung - 1) + RAIL * 0.4;
      // The further right, the sooner it turns: no line ever crosses another.
      lines.push({ key: `seed-${j}`, d: elbow(campX(j), campTop, x, bottom(rung), campTop - 12 - (n - j) * 10),
        kind: t.championUserId === c.userId ? 'won' : seeded ? 'set' : 'open', step: 0, mine: c.userId === myId });
    });
  }
  rungs.forEach((s, i) => {
    const won = s.winnerId != null;
    const from = !won ? 0.5 : s.winnerId === s.player1Id ? FACE_AT.left : FACE_AT.right;
    const last = i === n - 1;
    const [x1, y1, x2, y2] = [rungW(i) * from, top(i), last ? W / 2 : rungW(i + 1) * FACE_AT.left, last ? THRONE_H - 6 : bottom(i + 1)] as const;
    lines.push({ key: `rung-${s.id}`, d: elbow(x1, y1, x2, y2, y1 - GAP / 2), kind: won ? 'won' : 'open', step: i + 1, mine: false });
  });
  // Yours over the others, amber over all.
  const rank = (l: (typeof lines)[number]) => (l.kind === 'won' ? 2 : l.mine ? 1 : 0);
  lines.sort((a, b) => rank(a) - rank(b));

  const champion = t.championUserId;
  const light = champion ? colors.winner : '#FFFFFF';
  return (
    <View style={{ height }}>
      <Svg style={StyleSheet.absoluteFill} width={W} height={height} pointerEvents="none">
        <Defs>
          <RadialGradient id="throne" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={light} stopOpacity={champion ? 0.5 : themeName === 'light' ? 1 : 0.2} />
            <Stop offset="1" stopColor={light} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={light} stopOpacity={champion ? 0.22 : themeName === 'light' ? 0.9 : 0.09} />
            <Stop offset="1" stopColor={light} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {/* Light falling from the throne down the climb. */}
        <Polygon points={`${W / 2 - 26},60 ${W / 2 + 26},60 ${W},${height * 0.8} 0,${height * 0.8}`} fill="url(#beam)" />
        <Ellipse cx={W / 2} cy={92} rx={W * 0.48} ry={92} fill="url(#throne)" />
        {lines.map((l) =>
          l.kind === 'open'
            ? <Flowing key={l.key} d={l.d} flow={flow} color={l.mine ? colors.text : colors.textMuted} width={l.mine ? 2.5 : 2} />
            : l.kind === 'won'
              ? <WonLine key={l.key} d={l.d} flow={flow} delay={still ? null : 200 + l.step * 350} />
              : <Path key={l.key} d={l.d} fill="none" stroke={l.mine ? colors.text : colors.textMuted} strokeWidth={l.mine ? 2.5 : 2} strokeDasharray={[...DASH]} />,
        )}
      </Svg>

      <View style={styles.throne} accessible accessibilityLabel={champion ? `${nameOf(champion)} is the champion` : `The winner takes ${t.title}`}>
        {champion ? (
          <>
            <Text fixed style={styles.crown}>♛</Text>
            {Face && <View style={styles.throneFace}><Face leagueId={leagueId} userId={champion} name={nameOf(champion)} size={88} /></View>}
            <Text fixed style={styles.champion} numberOfLines={1}>{nameOf(champion)}</Text>
          </>
        ) : (
          <>
            <Crown size={72} strokeWidth={1} color={colors.text} />
            <Text fixed style={styles.waiting}>Who takes it?</Text>
          </>
        )}
      </View>

      {rungs.map((s, i) => (
        <View key={s.id} style={[styles.at, { top: top(i) }]}>
          <Poster t={t} series={s} width={rungW(i)} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles} face={Face} live={live.includes(s.id)}
            onPress={onMatch && s.winnerId != null ? () => onMatch(s) : undefined} />
        </View>
      ))}

      {hasCamp && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Qualifier, ${qualifier.filter((s) => s.winnerId != null).length} of ${qualifier.length} played. See the table`}
          onPress={onTable} style={({ pressed }) => [styles.camp, { top: campTop, width: W }, !seeded && t.status === 'live' && styles.campNow, pressed && styles.pressed]}>
          <View style={styles.campers}>
            {campers.map((c, j) => (
              <View key={c.userId} style={[styles.camper, { left: campX(j) - 45 }]}>
                <View>
                  {Face && <Face leagueId={leagueId} userId={c.userId} name={nameOf(c.userId)} size={48} />}
                  {started && <View style={styles.place}><Text fixed style={styles.placeNo}>{c.place}</Text></View>}
                </View>
                <Text fixed style={styles.camperName} numberOfLines={1}>{nameOf(c.userId)}</Text>
                <Text variant="small" muted numeric>{`${c.wins}–${c.losses}`}</Text>
              </View>
            ))}
          </View>
          <View style={styles.campFoot}>
            <Text variant="label">Qualifier</Text>
            <Text variant="small" muted style={styles.flex}>{`${qualifier.filter((s) => s.winnerId != null).length} of ${qualifier.length} played`}</Text>
            <Text variant="small" muted>Table</Text>
            <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
          </View>
        </Pressable>
      )}
    </View>
  );
}

/** Small dashes running up the line. */
function Flowing({ d, flow, color, width }: { d: string; flow: SharedValue<number>; color: string; width: number }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: flow.value }));
  return <AnimatedPath d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray={[...DASH]} animatedProps={props} />;
}

/** A winner's way up: amber dashes over a faint glow, lit rung after rung when the tower opens (delay null: at once). */
function WonLine({ d, flow, delay }: { d: string; flow: SharedValue<number>; delay: number | null }) {
  const lit = useSharedValue<number>(delay === null ? 1 : 0);
  useEffect(() => {
    lit.value = delay === null ? 1 : withDelay(delay, withTiming(1, { duration: 350 }));
  }, [delay, lit]);
  const dashes = useAnimatedProps(() => ({ strokeDashoffset: flow.value, strokeOpacity: lit.value }));
  const glow = useAnimatedProps(() => ({ strokeOpacity: lit.value * 0.16 }));
  return (
    <>
      <AnimatedPath d={d} fill="none" stroke={colors.winner} strokeWidth={8} strokeLinecap="round" animatedProps={glow} />
      <AnimatedPath d={d} fill="none" stroke={colors.winner} strokeWidth={2.5} strokeDasharray={[...DASH]} animatedProps={dashes} />
    </>
  );
}

const styles = StyleSheet.create({
  throne: { height: THRONE_H, alignItems: 'center', justifyContent: 'center' },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 34, lineHeight: 34, marginBottom: -4 },
  throneFace: { borderRadius: 50, borderWidth: 4, borderColor: colors.winner, backgroundColor: colors.bg },
  champion: { fontFamily: fonts.display, fontSize: 46, lineHeight: 48, letterSpacing: 0.6, color: colors.winner },
  waiting: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: 0.6, color: colors.text },
  at: { position: 'absolute', left: 0 },
  camp: { position: 'absolute', left: 0, height: CAMP_H, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  campNow: { borderColor: colors.text },
  pressed: { backgroundColor: colors.surfaceRaised },
  campers: { flex: 1 },
  camper: { position: 'absolute', top: space.md, width: 90, alignItems: 'center' },
  camperName: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: 0.4, color: colors.text },
  place: { position: 'absolute', right: -6, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  placeNo: { fontFamily: fonts.display, fontSize: 14, lineHeight: 17, color: colors.onAccent },
  campFoot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 40, paddingHorizontal: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
