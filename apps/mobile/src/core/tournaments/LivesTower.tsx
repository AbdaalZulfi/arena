import { Fragment } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { Tournament } from '@/src/core/tournaments/api';
import type { FaceOf } from '@/src/core/tournaments/Poster';
import { Flowing, GAP, Sky, Throne, THRONE_H, useFlow, WonLine } from '@/src/core/tournaments/Throne';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const FIRST_H = 128;
const NEXT_H = 96;
const BETWEEN = 56;

type Entry = Tournament['entries'][number];
const left = (e: Entry): number => e.livesLeft ?? e.lives ?? 0;

/**
 * Lucky Lives as a tower (Rauf's format, owner 2026-12-30; a tower like the other formats): the throne,
 * under it whoever has the most lives left, then the rest, and last those who have run out, the later the
 * higher. Each card shows the lives dealt as pips, the ones lost hollow, and the number left; the line
 * between two cards says how many lives apart they are.
 */
export function LivesTower({ tournament: t, leagueId, nameOf, face: Face, myId, width: column }: {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
  myId: number | null;
  /** How wide to draw it (tablets and desktops: its column); phones: the window less its edges. */
  width?: number;
}) {
  const screen = useWindowDimensions().width;
  const W = column ?? screen - space.edge * 2;
  const { flow, still } = useFlow();
  const champion = t.championUserId;
  /** They have thrown their dice; until then they have no lives to show. */
  const rolled = (e: Entry) => e.lives != null;
  const games = t.series.filter((s) => s.stage === 'lives');
  const round = games.reduce((n, s) => Math.max(n, s.round), 0);
  const now = games.filter((s) => s.round === round);
  /** Somebody's last game here (match ids only go up): of two who went out in the same round, the later is higher. */
  const lastGame = (e: Entry) => Math.max(0, ...games.filter((s) => s.player1Id === e.userId || s.player2Id === e.userId).flatMap((s) => s.matchIds));
  const gone = (e: Entry) => rolled(e) && left(e) === 0;
  // The champion first, then by lives left, then those still to roll, then those who ran out: the later round higher.
  const rows = [...t.entries].sort((a, b) => {
    if (champion != null && (a.userId === champion) !== (b.userId === champion)) return a.userId === champion ? -1 : 1;
    const la = left(a);
    const lb = left(b);
    if (gone(a) !== gone(b)) return gone(a) ? 1 : -1;
    return !gone(a) ? lb - la : (b.outInRound ?? 0) - (a.outInRound ?? 0) || lastGame(b) - lastGame(a);
  });
  const firstTop = THRONE_H + GAP;
  const top = (i: number) => (i === 0 ? firstTop : firstTop + FIRST_H + BETWEEN + (i - 1) * (NEXT_H + BETWEEN));
  const bottom = (i: number) => top(i) + (i === 0 ? FIRST_H : NEXT_H);
  const cardsEnd = bottom(rows.length - 1);
  const height = cardsEnd + space.lg + 44;
  const mid = W / 2;
  const line = (from: number, to: number) => `M${mid} ${from} V${to}`;
  const up = [line(top(0), THRONE_H - 6)];

  /** What separates a card from the one above it. */
  const between = (above: Entry, e: Entry): string => {
    if (!rolled(e) || !rolled(above)) return '';
    if (left(e) === 0) return e.outInRound != null ? `Out in round ${e.outInRound}` : 'Out';
    const gap = left(above) - left(e);
    return gap === 0 ? 'Level on lives' : `${gap} ${gap === 1 ? 'life' : 'lives'} behind`;
  };

  return (
    <View style={{ height }}>
      <Sky width={W} height={height} won={!!champion}>
        {rows.slice(1).map((r, i) => (
          <Flowing key={r.userId} d={line(top(i + 1), bottom(i))} flow={flow} color={colors.textMuted} width={2} />
        ))}
        {up.map((d, i) => (champion ? <WonLine key={d} d={d} flow={flow} delay={still ? null : 250 + i * 350} /> : <Flowing key={d} d={d} flow={flow} color={colors.text} width={2.5} />))}
      </Sky>

      <Throne t={t} leagueId={leagueId} nameOf={nameOf} face={Face} note={round > 1 || games.some((s) => s.winnerId != null) ? undefined : 'Every death costs a life. Last one in takes it.'} />

      {rows.map((r, i) => {
        const first = i === 0;
        const won = champion === r.userId;
        const dealt = rolled(r);
        const out = gone(r);
        const h = first ? FIRST_H : NEXT_H;
        const tone = won ? colors.winner : colors.text;
        const why = i > 0 ? between(rows[i - 1]!, r) : '';
        const note = out && first ? `Out in round ${r.outInRound ?? round}` : !dealt && round > 0 ? 'Still to roll' : null;
        return (
          <Fragment key={r.userId}>
            {why !== '' && (
              <View style={[styles.why, { top: top(i) - BETWEEN }]}>
                <Text variant="small" style={styles.whyText} numberOfLines={1}>{why}</Text>
              </View>
            )}
            <View accessible
              accessibilityLabel={`${i + 1}. ${nameOf(r.userId)}${dealt ? `, ${left(r)} of ${r.lives} lives left` : ''}${out ? ', out' : ''}${note && !out ? `. ${note}` : ''}`}
              style={[styles.card, { top: top(i), width: W, height: h }, won ? styles.won : r.userId === myId && styles.mine, out && !won && styles.out]}>
              <Svg style={StyleSheet.absoluteFill} width={W} height={h} pointerEvents="none">
                <Polygon points={`0,0 ${W * 0.62},0 ${W * 0.46},${h} 0,${h}`} fill={tone} fillOpacity={won ? 0.22 : first && dealt ? 0.1 : 0.04} />
              </Svg>
              {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={first ? 76 : 52} /></View>}
              <View style={styles.who}>
                <Text fixed style={[styles.name, !first && styles.nameNext]} color={tone} numberOfLines={1}>{nameOf(r.userId)}</Text>
                {dealt && (
                  <View style={styles.pips}>
                    {Array.from({ length: r.lives ?? 0 }, (_, n) => (
                      <View key={n} style={[styles.pip, n < left(r) ? { backgroundColor: tone } : styles.lost]} />
                    ))}
                  </View>
                )}
                {note && <Text variant="small" muted numberOfLines={1}>{note}</Text>}
              </View>
              <View style={styles.score}>
                <Text fixed style={[styles.lives, !first && styles.livesNext]} color={tone}>{dealt ? left(r) : '–'}</Text>
                <Text variant="small" muted>{dealt && left(r) === 1 ? 'life' : 'lives'}</Text>
              </View>
            </View>
          </Fragment>
        );
      })}

      <View style={styles.foot}>
        <Text variant="small" muted numberOfLines={1}>
          {round === 0 ? 'Everyone rolls their lives when it starts'
            : champion != null ? `${round} ${round === 1 ? 'round' : 'rounds'} played`
              : `Round ${round} · ${now.filter((s) => s.winnerId != null).length} of ${now.length} played`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  mine: { borderColor: colors.textMuted },
  won: { borderColor: colors.winnerEdge },
  out: { opacity: 0.6 },
  ring: { borderRadius: 44, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  who: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40, letterSpacing: 0.5 },
  nameNext: { fontSize: 26, lineHeight: 28 },
  pips: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 10, flexWrap: 'nowrap' },
  pip: { width: 8, height: 8, borderRadius: 4 },
  lost: { borderWidth: 1.5, borderColor: colors.track },
  score: { alignItems: 'center', minWidth: 48 },
  lives: { fontFamily: fonts.display, fontSize: 68, lineHeight: 68 },
  livesNext: { fontSize: 42, lineHeight: 42 },
  why: { position: 'absolute', left: 0, right: 0, height: BETWEEN, alignItems: 'center', justifyContent: 'center' },
  whyText: { paddingHorizontal: space.md, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 44, justifyContent: 'center' },
});
