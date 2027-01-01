import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { hillOf, separation, table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { ClimbTower } from '@/src/core/tournaments/ClimbTower';
import { DoubleElimTower } from '@/src/core/tournaments/DoubleElimTower';
import { HillTower } from '@/src/core/tournaments/HillTower';
import { LivesTower } from '@/src/core/tournaments/LivesTower';
import { useSeriesOn } from '@/src/core/tournaments/live';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { RobinTower } from '@/src/core/tournaments/RobinTower';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { StandingsRows } from '@/src/core/tournaments/Standings';
import { gameModules } from '@/src/games/registry';
import { colors, radius, space } from '@/src/theme/tokens';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

interface Props {
  tournament: Tournament;
  leagueId: number;
  gameId?: string;
  nameOf: (id: number | null | undefined) => string;
  /** What a score counts in this game ("kills"). */
  scoreLabel: string;
  roles: RoleLook[];
  /** Whose way up is drawn bright. */
  myId: number | null;
  /** Tablets and desktops: how wide to draw the picture (phones: the window less its edges). */
  width?: number;
}

/**
 * The Bracket tab (user decisions 2026-12-16): the tournament's shape, full height, one picture per format:
 * The Climb as a climb to the throne, a round robin as its table climbing to the same throne, double elimination
 * as its two brackets under the throne, Lucky Lives as everyone's lives under it, King of the Hill as the king
 * and the line. The numbers behind it (the
 * table, a match's details) open in bottom sheets. Everything follows the results.
 */
export function Bracket({ tournament: t, leagueId, gameId, nameOf, scoreLabel, roles, myId, width }: Props) {
  const [detailsOf, setDetailsOf] = useState<Series | null>(null);
  const tableSheet = useRef<BottomSheetModal>(null);
  const module = gameId ? gameModules[gameId] : undefined;
  const Details = module?.tournamentSeries?.Details;
  const live = useSeriesOn(leagueId, gameId);
  const watch = useOpenMatch(module?.MatchReveal);
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const decider = t.series.find((s) => s.stage === 'decider');
  const group = t.series.filter((s) => s.stage === 'qualifier' || s.stage === 'round_robin' || s.stage === 'group');
  const stage = group[0]?.stage;
  const rows = stage ? table(t, [stage]) : [];
  const hill = t.format === 'king_of_the_hill' ? hillOf(t) : null;

  // Why each player is ahead of the next one on the same wins.
  const reasons = rows.flatMap((x, i) => {
    const why = stage ? separation(t, stage, rows, i, nameOf, scoreLabel) : null;
    return why?.level ? [`${nameOf(x.userId)} over ${nameOf(rows[i + 1]!.userId)}: ${why.text}`] : [];
  });

  const openTable = () => tableSheet.current?.present();
  // A match being played that isn't yours opens to watch (owner 2026-12-19); any other shows its details.
  const openMatch = (s: Series) => {
    const others = myId !== null && s.player1Id != null && s.player2Id != null && s.player1Id !== myId && s.player2Id !== myId;
    if (others && t.status === 'live' && s.winnerId == null && live.includes(s.id)) {
      watch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, false);
    } else if (Details) setDetailsOf(s);
  };
  return (
    <View style={[styles.root, width !== undefined && { width, alignSelf: 'center' }]}>
      {t.format === 'lucky_lives' ? (
        <LivesTower tournament={t} leagueId={leagueId} nameOf={nameOf} face={module?.ProfileAvatar} myId={myId} width={width} />
      ) : hill ? (
        <HillTower tournament={t} hill={hill} leagueId={leagueId} nameOf={nameOf} face={module?.ProfileAvatar} live={live} myId={myId} width={width} />
      ) : t.format === 'double_elim' ? (
        <DoubleElimTower tournament={t} rows={rows} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles}
          face={module?.ProfileAvatar} live={live} myId={myId} onMatch={openMatch} onTable={openTable} width={width} />
      ) : rungs.length > 0 ? (
        <ClimbTower tournament={t} rungs={rungs} rows={rows} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles}
          face={module?.ProfileAvatar} live={live} myId={myId} onMatch={openMatch} onTable={openTable} width={width} />
      ) : (
        <RobinTower tournament={t} games={group} rows={rows} decider={decider} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles}
          face={module?.ProfileAvatar} live={live} myId={myId} onMatch={openMatch} onTable={openTable} width={width} />
      )}
      {/* The round robin has them on its lines, and so has King of the Hill's first round. */}
      {t.format !== 'king_of_the_hill' && (stage === 'qualifier' || stage === 'group') && reasons.length > 0 && (
        <View style={styles.reasons}>
          <Text variant="small" muted>Level on wins</Text>
          {reasons.map((x) => <Text key={x} variant="label" style={styles.center}>{x}</Text>)}
        </View>
      )}

      <Sheet ref={tableSheet} title={t.format === 'king_of_the_hill' ? 'First round' : stage === 'qualifier' ? 'Qualifier' : stage === 'group' ? 'Group stage' : 'Round robin'}>
        <View style={styles.card}>
          <StandingsRows t={t} rows={rows} games={group} nameOf={nameOf} scoreLabel={scoreLabel} />
        </View>
        {reasons.map((x) => <Text key={x} variant="small" muted>{x}</Text>)}
        <Text variant="small" muted>{`Level on wins? Their own matches decide, then ${scoreLabel}, then who won last.`}</Text>
      </Sheet>
      {Details && detailsOf && <Details leagueId={leagueId} tournament={t} series={detailsOf} onClose={() => setDetailsOf(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  center: { textAlign: 'center' },
  reasons: { alignItems: 'center', gap: 2 },
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
});
