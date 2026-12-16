import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { levelPlayers, table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { ClimbTower } from '@/src/core/tournaments/ClimbTower';
import { Poster } from '@/src/core/tournaments/Poster';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { StandingsRows } from '@/src/core/tournaments/Standings';
import { TitleRace } from '@/src/core/tournaments/TitleRace';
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
}

const useNoLive = (_leagueId: number): number[] => [];

/**
 * The Bracket tab (user decisions 2026-12-16): the tournament's shape, full height, one picture per format:
 * The Climb as a climb to the throne, a round robin as a race to the crown. The numbers behind it (the
 * table, a match's details) open in bottom sheets. Everything follows the results.
 */
export function Bracket({ tournament: t, leagueId, gameId, nameOf, scoreLabel, roles, myId }: Props) {
  const { width } = useWindowDimensions();
  const [detailsOf, setDetailsOf] = useState<Series | null>(null);
  const tableSheet = useRef<BottomSheetModal>(null);
  const module = gameId ? gameModules[gameId] : undefined;
  const Details = module?.tournamentSeries?.Details;
  const live = (module?.tournamentSeries?.useLive ?? useNoLive)(leagueId);
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const decider = t.series.find((s) => s.stage === 'decider');
  const group = t.series.filter((s) => s.stage === 'qualifier' || s.stage === 'round_robin');
  const stage = group[0]?.stage;
  const rows = stage ? table(t, [stage]) : [];

  const level = stage ? levelPlayers(t, stage, rows) : null;
  const names = level?.map((x) => nameOf(x.userId)) ?? [];
  const rule =
    stage === 'round_robin' && level?.[0] === rows[0]
      ? decider ? 'One game decides the title.' : 'If it ends that way, one game decides the title.'
      : `${scoreLabel.charAt(0).toUpperCase()}${scoreLabel.slice(1)} decide the order.`;
  const tie = level ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are level. ${rule}` : null;

  const openTable = () => tableSheet.current?.present();
  const openMatch = Details ? setDetailsOf : undefined;
  return (
    <View style={styles.root}>
      {rungs.length > 0 ? (
        <ClimbTower tournament={t} rungs={rungs} rows={rows} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles}
          face={module?.ProfileAvatar} live={live} myId={myId} onMatch={openMatch} onTable={openTable} />
      ) : (
        <>
          <TitleRace tournament={t} games={group} rows={rows} leagueId={leagueId} nameOf={nameOf} face={module?.ProfileAvatar} onTable={openTable} />
          {decider && (
            <Poster t={t} series={decider} width={width - space.edge * 2} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles}
              face={module?.ProfileAvatar} live={live.includes(decider.id)} onPress={openMatch && decider.winnerId != null ? () => openMatch(decider) : undefined} />
          )}
        </>
      )}
      {tie && <Text variant="small" muted style={styles.center}>{tie}</Text>}

      <Sheet ref={tableSheet} title={stage === 'qualifier' ? 'Qualifier' : 'Round robin'}>
        <View style={styles.card}>
          <StandingsRows t={t} rows={rows} games={group} nameOf={nameOf} scoreLabel={scoreLabel} />
        </View>
        {tie && <Text variant="small" muted>{tie}</Text>}
      </Sheet>
      {Details && detailsOf && <Details leagueId={leagueId} tournament={t} series={detailsOf} onClose={() => setDetailsOf(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  center: { textAlign: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
});
