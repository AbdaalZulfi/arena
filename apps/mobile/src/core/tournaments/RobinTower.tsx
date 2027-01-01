import { ChevronRight } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { separation, signed, topLevel, type Series, type TableRow, type Tournament } from '@/src/core/tournaments/api';
import { Poster, POSTER_H, type FaceOf } from '@/src/core/tournaments/Poster';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { Flowing, GAP, Sky, Throne, THRONE_H, useFlow, WonLine } from '@/src/core/tournaments/Throne';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const FIRST_H = 128;
const NEXT_H = 88;
const BETWEEN = 56;

/**
 * A round robin as a tower (user decision 2026-12-16: like The Climb): the throne, whoever is in front right
 * under it, and the others below, with what separates them on the line between ("1 win behind", "1–1 against
 * each other, kills 3–1"). A decider, when it comes to one, stands between the leader and the throne. King of
 * the Hill's first round looks the same: everyone plays everyone, and the one in front becomes the first king.
 */
export function RobinTower({ tournament: t, games, rows, decider, leagueId, nameOf, scoreLabel, roles, face: Face, live, myId, onMatch, onTable, width: column }: {
  tournament: Tournament;
  games: Series[];
  rows: TableRow[];
  decider?: Series;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  scoreLabel: string;
  roles: RoleLook[];
  face?: FaceOf;
  live: number[];
  myId: number | null;
  onMatch?: (s: Series) => void;
  onTable: () => void;
  /** How wide to draw it (tablets and desktops: its column); phones: the window less its edges. */
  width?: number;
}) {
  const screen = useWindowDimensions().width;
  const W = column ?? screen - space.edge * 2;
  const { flow, still } = useFlow();
  const champion = t.championUserId;
  const played = games.filter((g) => g.winnerId != null).length;
  const started = played > 0;
  const stage = games[0]?.stage ?? 'round_robin';
  const forKing = t.format === 'king_of_the_hill';
  const onlyADecider = !forKing && !champion && !decider && topLevel(t, stage, rows);

  const firstTop = THRONE_H + GAP + (decider ? POSTER_H + GAP : 0);
  const top = (i: number) => (i === 0 ? firstTop : firstTop + FIRST_H + BETWEEN + (i - 1) * (NEXT_H + BETWEEN));
  const bottom = (i: number) => top(i) + (i === 0 ? FIRST_H : NEXT_H);
  const height = bottom(rows.length - 1) + space.lg + 44;
  const mid = W / 2;
  const line = (from: number, to: number) => `M${mid} ${from} V${to}`;
  const up = [...(decider ? [line(top(0), top(0) - GAP), line(THRONE_H + GAP, THRONE_H - 6)] : [line(top(0), THRONE_H - 6)])];

  return (
    <View style={{ height }}>
      <Sky width={W} height={height} won={!!champion}>
        {rows.slice(1).map((r, i) => (
          <Flowing key={r.userId} d={line(top(i + 1), bottom(i))} flow={flow} color={colors.textMuted} width={2} />
        ))}
        {up.map((d, i) => (champion ? <WonLine key={d} d={d} flow={flow} delay={still ? null : 250 + i * 350} /> : <Flowing key={d} d={d} flow={flow} color={colors.text} width={2.5} />))}
      </Sky>

      <Throne t={t} leagueId={leagueId} nameOf={nameOf} face={Face} note={forKing ? 'Most wins here is the first king.' : started ? undefined : 'Everyone plays everyone. Most wins takes it.'} />

      {decider && (
        <View style={[styles.at, { top: THRONE_H + GAP }]}>
          <Poster t={t} series={decider} width={W} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles} face={Face} live={live.includes(decider.id)}
            onPress={onMatch && decider.winnerId != null ? () => onMatch(decider) : undefined} />
        </View>
      )}

      {rows.map((r, i) => {
        const first = i === 0;
        const won = champion === r.userId;
        const h = first ? FIRST_H : NEXT_H;
        const mine = games.filter((g) => g.player1Id === r.userId || g.player2Id === r.userId);
        const why = i > 0 ? separation(t, stage, rows, i - 1, nameOf, scoreLabel) : null;
        const tone = won ? colors.winner : colors.text;
        return (
          <Fragment key={r.userId}>
            {why && (
              <View style={[styles.why, { top: top(i) - BETWEEN }]}>
                <Text variant="small" style={styles.whyText} numberOfLines={1}>{why.level ? `Level on wins · ${why.text}` : why.text}</Text>
              </View>
            )}
            <View accessible accessibilityLabel={`${i + 1}. ${nameOf(r.userId)}, ${r.wins} wins, ${r.losses} losses, ${scoreLabel} ${r.scored} to ${r.conceded}`}
              style={[styles.card, { top: top(i), width: W, height: h }, won ? styles.won : r.userId === myId && styles.mine]}>
              <Svg style={StyleSheet.absoluteFill} width={W} height={h} pointerEvents="none">
                <Polygon points={`0,0 ${W * 0.62},0 ${W * 0.46},${h} 0,${h}`} fill={tone} fillOpacity={won ? 0.22 : first && started ? 0.1 : 0.04} />
              </Svg>
              <View>
                {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={first ? 76 : 52} /></View>}
                {started && <View style={[styles.place, won && styles.placeWon]}><Text fixed style={styles.placeNo}>{i + 1}</Text></View>}
              </View>
              <View style={styles.who}>
                <Text fixed style={[styles.name, !first && styles.nameNext]} color={tone} numberOfLines={1}>{nameOf(r.userId)}</Text>
                <View style={styles.pips}>
                  {mine.map((g) => (
                    <View key={g.id} style={[styles.pip, g.winnerId == null ? styles.left : g.winnerId === r.userId ? { backgroundColor: tone } : styles.lost]} />
                  ))}
                </View>
                {started && <Text variant="small" muted numeric>{`${r.scored}–${r.conceded} ${scoreLabel} (${signed(r.scored - r.conceded)})`}</Text>}
              </View>
              <View style={styles.score}>
                <Text fixed style={[styles.wins, !first && styles.winsNext]} color={tone}>{r.wins}</Text>
                <Text variant="small" muted>{r.wins === 1 ? 'win' : 'wins'}</Text>
              </View>
            </View>
          </Fragment>
        );
      })}

      <Pressable accessibilityRole="button" onPress={onTable} style={({ pressed }) => [styles.foot, pressed && styles.pressed]}
        accessibilityLabel={`${played} of ${games.length} played. See the table`}>
        <Text variant="small" muted style={styles.flex} numberOfLines={1}>
          {`${played} of ${games.length} played${onlyADecider ? ' · a tie means a decider' : ''}`}
        </Text>
        <Text variant="small" muted>Table</Text>
        <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute', left: 0 },
  card: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  mine: { borderColor: colors.textMuted },
  won: { borderColor: colors.winnerEdge },
  ring: { borderRadius: 44, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  place: { position: 'absolute', right: -4, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  placeWon: { backgroundColor: colors.winner },
  placeNo: { fontFamily: fonts.display, fontSize: 14, lineHeight: 17, color: colors.onAccent },
  who: { flex: 1, minWidth: 0, gap: 3 },
  name: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40, letterSpacing: 0.5 },
  nameNext: { fontSize: 26, lineHeight: 28 },
  pips: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 12 },
  pip: { width: 10, height: 10, borderRadius: 5 },
  lost: { borderWidth: 2, borderColor: colors.textMuted },
  left: { width: 5, height: 5, borderRadius: 3, marginHorizontal: 2, backgroundColor: colors.track },
  score: { alignItems: 'center', minWidth: 44 },
  wins: { fontFamily: fonts.display, fontSize: 68, lineHeight: 68 },
  winsNext: { fontSize: 42, lineHeight: 42 },
  why: { position: 'absolute', left: 0, right: 0, height: BETWEEN, alignItems: 'center', justifyContent: 'center' },
  whyText: { paddingHorizontal: space.md, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
});
