import { Crown } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { HILL_WINS, type Hill, type Tournament } from '@/src/core/tournaments/api';
import type { FaceOf } from '@/src/core/tournaments/Poster';
import { Flowing, GAP, Sky, Throne, THRONE_H, useFlow, WonLine } from '@/src/core/tournaments/Throne';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { Text } from '@/src/ui/Text';

const FIRST_H = 128;
const NEXT_H = 96;
const BETWEEN = 56;

/**
 * King of the Hill as a tower (owner 2027-01-01; a tower like the other formats): the throne, the king right
 * under it, and the line behind, whoever is next first. Each card has the player's wins as king, one pip for
 * each of the three that take the title; they stay when the hill is lost. Once it is won: the champion, then
 * the others by their wins.
 */
export function HillTower({ tournament: t, hill, leagueId, nameOf, face: Face, live, myId, width: column }: {
  tournament: Tournament;
  hill: Hill;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
  /** The series being played right now. */
  live: number[];
  myId: number | null;
  /** How wide to draw it (tablets and desktops: its column); phones: the window less its edges. */
  width?: number;
}) {
  const screen = useWindowDimensions().width;
  const W = column ?? screen - space.edge * 2;
  const { flow, still } = useFlow();
  const champion = t.championUserId;
  const games = t.series.filter((s) => s.stage === 'hill');
  const played = games.filter((s) => s.winnerId != null).length;
  const on = t.status === 'live' && games.some((s) => s.winnerId == null && live.includes(s.id));
  const winsOf = (id: number) => hill.wins.get(id) ?? 0;
  const inOrder = [hill.king, ...hill.line];
  const rows = champion == null ? inOrder : [champion, ...inOrder.filter((id) => id !== champion).sort((a, b) => winsOf(b) - winsOf(a))];

  const firstTop = THRONE_H + GAP;
  const top = (i: number) => (i === 0 ? firstTop : firstTop + FIRST_H + BETWEEN + (i - 1) * (NEXT_H + BETWEEN));
  const bottom = (i: number) => top(i) + (i === 0 ? FIRST_H : NEXT_H);
  const height = bottom(rows.length - 1) + space.lg + 44;
  const mid = W / 2;
  const line = (from: number, to: number) => `M${mid} ${from} V${to}`;
  const up = line(top(0), THRONE_H - 6);

  /** On the line between a card and the one above it: whose turn it is, or once it's won, how far off they were. */
  const between = (i: number): string => {
    if (champion == null) return i === 1 ? (on ? 'Playing now' : 'Next up') : `${i}${i === 2 ? 'nd' : i === 3 ? 'rd' : 'th'} in line`;
    const gap = winsOf(rows[i - 1]!) - winsOf(rows[i]!);
    return gap === 0 ? 'Level on wins' : gap < 0 ? '' : `${gap} ${gap === 1 ? 'win' : 'wins'} behind`;
  };

  return (
    <View style={{ height }}>
      <Sky width={W} height={height} won={!!champion}>
        {rows.slice(1).map((id, i) => (
          <Flowing key={id} d={line(top(i + 1), bottom(i))} flow={flow} color={colors.textMuted} width={2} />
        ))}
        {champion ? <WonLine d={up} flow={flow} delay={still ? null : 250} /> : <Flowing d={up} flow={flow} color={colors.text} width={2.5} />}
      </Sky>

      <Throne t={t} leagueId={leagueId} nameOf={nameOf} face={Face} note={`First to ${HILL_WINS} wins as king.`} />

      {rows.map((id, i) => {
        const first = i === 0;
        const won = champion === id;
        const king = champion == null && first;
        const wins = winsOf(id);
        const h = first ? FIRST_H : NEXT_H;
        const tone = won ? colors.winner : colors.text;
        const says = i > 0 ? between(i) : '';
        return (
          <Fragment key={id}>
            {says !== '' && (
              <View style={[styles.says, { top: top(i) - BETWEEN }]}>
                <View style={styles.pill}>
                  {i === 1 && champion == null && on && <PulseDot />}
                  <Text variant="small" numberOfLines={1}>{says}</Text>
                </View>
              </View>
            )}
            <View accessible
              accessibilityLabel={`${nameOf(id)}, ${won ? 'champion' : king ? 'king' : says || 'in line'}, ${wins} of ${HILL_WINS} wins as king`}
              style={[styles.card, { top: top(i), width: W, height: h }, won ? styles.won : id === myId && styles.mine]}>
              <Svg style={StyleSheet.absoluteFill} width={W} height={h} pointerEvents="none">
                <Polygon points={`0,0 ${W * 0.62},0 ${W * 0.46},${h} 0,${h}`} fill={tone} fillOpacity={won ? 0.22 : first ? 0.1 : 0.04} />
              </Svg>
              {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={id} name={nameOf(id)} size={first ? 76 : 52} /></View>}
              <View style={styles.who}>
                <Text fixed style={[styles.name, !first && styles.nameNext]} color={tone} numberOfLines={1}>{nameOf(id)}</Text>
                <View style={styles.pips}>
                  {Array.from({ length: Math.max(HILL_WINS, wins) }, (_, n) => (
                    <View key={n} style={[styles.pip, n < wins ? { backgroundColor: tone } : styles.toWin]} />
                  ))}
                </View>
                {king && (
                  <View style={styles.king}>
                    <Crown size={14} strokeWidth={iconStroke} color={colors.textMuted} />
                    <Text variant="small" muted>King of the hill</Text>
                  </View>
                )}
              </View>
              <View style={styles.score}>
                <Text fixed style={[styles.wins, !first && styles.winsNext]} color={tone}>{wins}</Text>
                <Text variant="small" muted>{wins === 1 ? 'win' : 'wins'}</Text>
              </View>
            </View>
          </Fragment>
        );
      })}

      <View style={styles.foot}>
        <Text variant="small" muted numberOfLines={1}>{`${played} ${played === 1 ? 'game' : 'games'} played on the hill`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  mine: { borderColor: colors.textMuted },
  won: { borderColor: colors.winnerEdge },
  ring: { borderRadius: 44, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  who: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40, letterSpacing: 0.5 },
  nameNext: { fontSize: 26, lineHeight: 28 },
  pips: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 12 },
  pip: { width: 10, height: 10, borderRadius: 5 },
  toWin: { borderWidth: 1.5, borderColor: colors.track },
  king: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  score: { alignItems: 'center', minWidth: 48 },
  wins: { fontFamily: fonts.display, fontSize: 68, lineHeight: 68 },
  winsNext: { fontSize: 42, lineHeight: 42 },
  says: { position: 'absolute', left: 0, right: 0, height: BETWEEN, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.surfaceRaised },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 44, justifyContent: 'center' },
});
