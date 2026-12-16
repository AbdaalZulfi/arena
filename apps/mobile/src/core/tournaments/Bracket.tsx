import { Crown } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ladderPlaces, levelPlayers, seriesLabel, table, type Place, type Series, type Tournament } from '@/src/core/tournaments/api';
import { StandingsRows } from '@/src/core/tournaments/Standings';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

interface Props {
  tournament: Tournament;
  leagueId: number;
  gameId?: string;
  nameOf: (id: number | null | undefined) => string;
  /** What a score counts in this game ("kills"). */
  scoreLabel: string;
}

const BOX_H = 104;
const STEP_GAP = 30;

/**
 * The Bracket tab (user decision 2026-12-16): The Climb's ladder as stairs up to the final, then the table
 * that seeds it; a round robin has who's in front, then its table. Everything follows the results: a place
 * nobody has earned yet shows who holds it now ("1st now"). Wins are big and the kills beside them. A finished match opens its details.
 */
export function Bracket({ tournament: t, leagueId, gameId, nameOf, scoreLabel }: Props) {
  const { width } = useWindowDimensions();
  const [detailsOf, setDetailsOf] = useState<Series | null>(null);
  const Details = gameId ? gameModules[gameId]?.tournamentSeries?.Details : undefined;
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const decider = t.series.find((s) => s.stage === 'decider');
  const group = t.series.filter((s) => s.stage === 'qualifier' || s.stage === 'round_robin');
  const stage = group[0]?.stage;
  const rows = stage ? table(t, [stage]) : [];
  const level = stage ? levelPlayers(t, stage, rows) : null;
  const levelAtTop = stage === 'round_robin' && !!level && level[0] === rows[0];
  const levelNames = level?.map((x) => nameOf(x.userId)) ?? [];
  const tie = level
    ? `${levelNames.slice(0, -1).join(', ')} and ${levelNames[levelNames.length - 1]} are level. ${
        levelAtTop ? (decider ? 'One game decides the title.' : 'If it ends that way, one game decides the title.') : `${scoreLabel.charAt(0).toUpperCase()}${scoreLabel.slice(1)} decide the order.`
      }`
    : null;
  const leader = stage === 'round_robin' && !levelAtTop && rows[0] && rows[0].wins > 0 ? rows[0].userId : null;

  const full = width - space.edge * 2;
  const boxW = rungs.length <= 1 ? Math.min(220, full) : rungs.length === 2 ? Math.floor(full * 0.5) : Math.floor(full * 0.45);
  const stepX = rungs.length > 1 ? (full - boxW) / (rungs.length - 1) : 0;
  const left = (i: number) => Math.round(rungs.length > 1 ? i * stepX : (full - boxW) / 2);
  const top = (i: number) => (rungs.length - 1 - i) * (BOX_H + STEP_GAP);
  const box = (s: Series) => (
    <MatchBox key={s.id} t={t} series={s} nameOf={nameOf} scoreLabel={scoreLabel} onPress={Details && s.winnerId != null ? () => setDetailsOf(s) : undefined} />
  );

  return (
    <View style={styles.root}>
      {rungs.length > 0 && (
        <View style={{ height: rungs.length * BOX_H + (rungs.length - 1) * STEP_GAP }}>
          <Svg style={StyleSheet.absoluteFill} width={full} height="100%" pointerEvents="none">
            {rungs.slice(0, -1).map((s, i) => {
              // Out of the right side of a rung, up into the one above.
              const x = left(i + 1) + boxW * 0.75;
              const y = top(i) + BOX_H / 2;
              const done = s.winnerId != null;
              return (
                <Path key={s.id} d={`M${left(i) + boxW} ${y} H${x - 10} Q${x} ${y} ${x} ${y - 10} V${top(i + 1) + BOX_H}`}
                  fill="none" stroke={done ? colors.text : colors.track} strokeWidth={2} strokeDasharray={done ? undefined : '4 5'} />
              );
            })}
          </Svg>
          {rungs.length > 1 && (
            <View style={[styles.corner, { width: left(rungs.length - 1) - space.md }]}>
              <Prize name={t.championUserId ? nameOf(t.championUserId) : null} line={t.championUserId ? 'Champion' : 'For the title'} won={!!t.championUserId} />
            </View>
          )}
          {rungs.map((s, i) => (
            <View key={s.id} style={[styles.at, { left: left(i), top: top(i), width: boxW }]}>{box(s)}</View>
          ))}
        </View>
      )}

      {/* A round robin has no ladder: who'd take the title as it stands, and the decider if it comes to one. */}
      {stage === 'round_robin' && (
        <View style={styles.top}>
          <View style={styles.flex}>
            <Prize name={t.championUserId ? nameOf(t.championUserId) : leader ? nameOf(leader) : null}
              line={t.championUserId ? 'Champion' : leader ? 'In front' : levelAtTop ? 'Level at the top' : 'For the title'} won={!!t.championUserId} />
          </View>
          {decider && <View style={styles.flex}>{box(decider)}</View>}
        </View>
      )}

      {stage && (
        <View style={styles.section}>
          <View style={styles.head}>
            <Text fixed accessibilityRole="header" style={styles.title}>{stage === 'qualifier' ? 'Qualifier' : 'Round robin'}</Text>
            <Text variant="small" muted>{`${group.filter((s) => s.winnerId != null).length} of ${group.length} played`}</Text>
          </View>
          <View style={styles.card}>
            <StandingsRows t={t} rows={rows} games={group} nameOf={nameOf} scoreLabel={scoreLabel} />
          </View>
          {tie && <Text variant="small" muted>{tie}</Text>}
        </View>
      )}
      {Details && detailsOf && <Details leagueId={leagueId} tournament={t} series={detailsOf} onClose={() => setDetailsOf(null)} />}
    </View>
  );
}

/** Who has the title, or who's closest to it. Amber only once it's won. */
function Prize({ name, line, won }: { name: string | null; line: string; won: boolean }) {
  return (
    <View style={styles.prize} accessible accessibilityLabel={name ? `${name}. ${line}` : line}>
      <Crown size={iconSize.lg} strokeWidth={iconStroke} color={won ? colors.winner : colors.textMuted} />
      {name && <Text fixed style={styles.champion} color={won ? colors.winner : colors.text} numberOfLines={1}>{name}</Text>}
      <Text variant="small" muted>{line}</Text>
    </View>
  );
}

/** One ladder match: both places with wins and kills. The winner is amber with ♛. */
function MatchBox({ t, series: s, nameOf, scoreLabel, onPress }: {
  t: Tournament;
  series: Series;
  nameOf: Props['nameOf'];
  scoreLabel: string;
  onPress?: () => void;
}) {
  const firm = (id: number | null | undefined): Place => ({ label: id != null ? nameOf(id) : 'To come', tag: null, firm: id != null });
  const [a, b] = s.stage === 'climb' ? ladderPlaces(t, s, nameOf) : [firm(s.player1Id), firm(s.player2Id)];
  const played = s.matchIds.length > 0;
  const now = t.status === 'live' && s.winnerId == null && s.player1Id != null && s.player2Id != null;
  const line = (id: number | null | undefined, { label, tag, firm: sure }: Place, wins: number, score: number): ReactNode => {
    const won = s.winnerId != null && s.winnerId === id;
    const out = !sure || (s.winnerId != null && !won);
    return (
      <View style={styles.line}>
        <Text numberOfLines={1} style={[styles.flex, won && styles.bold]} muted={out} color={won ? colors.winner : undefined}>
          {won ? `♛ ${label}` : label}
        </Text>
        {!played && tag && <Text variant="small" muted>{tag}</Text>}
        {played && <Text variant="small" muted numeric>{score}</Text>}
        {(played || wins > 0) && s.player1Id != null && (
          <Text fixed style={styles.wins} color={won ? colors.winner : out ? colors.textMuted : colors.text}>{wins}</Text>
        )}
      </View>
    );
  };
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${seriesLabel(t, s)}: ${a.label}${a.tag ? ` (${a.tag})` : ''}${played ? ` ${s.wins1} wins, ${s.score1} ${scoreLabel}` : ''} vs ${b.label}${b.tag ? ` (${b.tag})` : ''}${played ? ` ${s.wins2} wins, ${s.score2} ${scoreLabel}` : ''}${s.winnerId ? `. ${nameOf(s.winnerId)} won` : ''}`}
      style={({ pressed }) => [styles.box, now && styles.boxNow, pressed && styles.pressed]}>
      <View style={styles.boxHead}>
        <Text variant="small" muted numberOfLines={1} style={styles.flex}>
          {[seriesLabel(t, s), played ? null : s.role].filter(Boolean).join(' · ')}
        </Text>
        {played && <Text variant="small" muted>{scoreLabel}</Text>}
        {played && <View style={styles.winsSpace} />}
      </View>
      {line(s.player1Id, a, s.wins1, s.score1)}
      <View style={styles.rule} />
      {line(s.player2Id, b, s.wins2, s.score2)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  at: { position: 'absolute' },
  corner: { position: 'absolute', left: 0, top: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  prize: { height: BOX_H, alignItems: 'center', justifyContent: 'center', gap: 2 },
  champion: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.4 },
  box: { height: BOX_H, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  boxNow: { borderColor: colors.text },
  pressed: { backgroundColor: colors.surfaceRaised },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 24 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 32 },
  rule: { height: 1, backgroundColor: colors.border },
  wins: { width: 14, textAlign: 'right', fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  winsSpace: { width: 14 },
  bold: { fontFamily: fonts.bold },
  flex: { flex: 1, minWidth: 0 },
  section: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, color: colors.text, letterSpacing: 0.4 },
  card: { borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
});
