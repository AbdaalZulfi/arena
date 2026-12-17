import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Path } from 'react-native-svg';

import { signed, type Series, type TableRow, type Tournament } from '@/src/core/tournaments/api';
import { FACE_AT, Poster, POSTER_H, type FaceOf } from '@/src/core/tournaments/Poster';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { DASHES, Flowing, GAP, Sky, Throne, THRONE_H, useFlow, WonLine } from '@/src/core/tournaments/Throne';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const CAMP_H = 158;
/** Room on the right of a rung for the line of each player who enters higher up. */
const RAIL = 26;

/**
 * The Climb as a climb (user decision 2026-12-16: vertical, no tabs): the throne on top, the final under it,
 * the rungs, and everyone at base camp, by place. Each player's line runs up to the match they enter; a
 * winner's runs amber to the next one, and yours is the bright one. Lines still open flow upwards. It all follows the results.
 */
export function ClimbTower({ tournament: t, rungs, rows, leagueId, nameOf, scoreLabel, roles, face: Face, live, myId, onMatch, onTable, width: column }: {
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
  /** How wide to draw it (tablets and desktops: its column); phones: the window less its edges. */
  width?: number;
}) {
  const { width } = useWindowDimensions();
  const { flow, still } = useFlow();

  const W = column ?? width - space.edge * 2;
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
  return (
    <View style={{ height }}>
      {/* Settled lines are drawn with the light, under the moving ones (they meet the open rungs only end to end). */}
      <Sky width={W} height={height} won={!!champion}
        still={lines.filter((l) => l.kind === 'set').map((l) => (
          <Path key={l.key} d={l.d} fill="none" stroke={l.mine ? colors.text : colors.textMuted} strokeWidth={l.mine ? 2.5 : 2} strokeDasharray={DASHES} />
        ))}>
        {lines.map((l) =>
          l.kind === 'open'
            ? <Flowing key={l.key} d={l.d} flow={flow} color={l.mine ? colors.text : colors.textMuted} width={l.mine ? 2.5 : 2} />
            : l.kind === 'won'
              ? <WonLine key={l.key} d={l.d} flow={flow} delay={still ? null : 200 + l.step * 350} />
              : null,
        )}
      </Sky>

      <Throne t={t} leagueId={leagueId} nameOf={nameOf} face={Face} />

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
                <Text variant="small" muted numeric>{`${c.wins}–${c.losses}${started ? ` · ${signed(c.scored - c.conceded)}` : ''}`}</Text>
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

const styles = StyleSheet.create({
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
