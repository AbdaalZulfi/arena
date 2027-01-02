import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { bountyOf, hillOf, JOUST, ladderOf, lastRoundGames, playable, separation, table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { ClimbLadder } from '@/src/core/tournaments/ClimbLadder';
import { DoubleElimTree } from '@/src/core/tournaments/DoubleElimTree';
import { BountyPicture } from '@/src/core/tournaments/BountyPicture';
import { HillPicture } from '@/src/core/tournaments/HillPicture';
import { LadderPicture } from '@/src/core/tournaments/LadderPicture';
import { LivesStacks } from '@/src/core/tournaments/LivesStacks';
import { StepCard } from '@/src/core/tournaments/Step';
import { useSeriesOn } from '@/src/core/tournaments/live';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { RobinGrid } from '@/src/core/tournaments/RobinGrid';
import { StandingsRows } from '@/src/core/tournaments/Standings';
import { story } from '@/src/core/tournaments/story';
import { Throne } from '@/src/core/tournaments/Throne';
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
  /** A match that isn't yours opens to watch. */
  myId: number | null;
  /** Tablets and desktops: how wide to draw the picture (phones: the window less its edges). */
  width?: number;
}

/**
 * The Bracket tab (redone for the owner 2027-01-02: it was "not really explaining what is happening"): first
 * what's going on and what it's for, in words, then one picture per format: The Climb as its ladder, The
 * Joust as who beat who, double elimination as its two brackets on one screen, Lucky Lives as stacks of
 * lives, King of the Hill as the hill. Once it's won the champion stands over it in amber. The numbers
 * behind it (the table, a match's details) open in bottom sheets. Everything follows the results.
 */
export function Bracket({ tournament: t, leagueId, gameId, nameOf, scoreLabel, myId, width: column }: Props) {
  const window = useWindowDimensions().width;
  const width = column ?? window - space.edge * 2;
  const [detailsOf, setDetailsOf] = useState<Series | null>(null);
  const tableSheet = useRef<BottomSheetModal>(null);
  const module = gameId ? gameModules[gameId] : undefined;
  const Details = module?.tournamentSeries?.Details;
  const live = useSeriesOn(leagueId, gameId);
  const watch = useOpenMatch(module?.MatchReveal);
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const decider = t.series.find((s) => s.stage === 'decider');
  const group = t.series.filter((s) => s.stage === 'qualifier' || JOUST.includes(s.stage) || s.stage === 'group');
  const stage = group[0]?.stage;
  const joust = t.format === 'round_robin';
  const stages = joust ? JOUST : stage ? [stage] : [];
  const rows = stage ? table(t, stages) : [];
  const hill = t.format === 'king_of_the_hill' ? hillOf(t) : null;
  const ladder = ladderOf(t);
  const bounty = bountyOf(t);
  const inPicture = !!hill || !!ladder || !!bounty;

  // Why each player is ahead of the next one on the same wins.
  const reasons = rows.flatMap((x, i) => {
    // The Joust's top two aren't put in order by this: they play one more game.
    const why = stage && !(joust && i === 0) ? separation(t, stages, rows, i, nameOf, scoreLabel) : null;
    return why?.level && x.wins > 0 ? [`${nameOf(x.userId)} over ${nameOf(rows[i + 1]!.userId)}: ${why.text}`] : [];
  });

  const openTable = () => tableSheet.current?.present();
  // Yours to play opens on its page, one being played opens to watch (owner 2026-12-19), a finished one shows its details.
  const mine = (s: Series) => myId !== null && (s.player1Id === myId || s.player2Id === myId);
  const canOpen = (s: Series) => (playable(t, s) ? mine(s) || (myId !== null && live.includes(s.id)) : s.winnerId != null && !!Details);
  const openMatch = (s: Series) => {
    if (playable(t, s)) watch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, false);
    else setDetailsOf(s);
  };
  const on = { tournament: t, leagueId, nameOf, face: module?.ProfileAvatar, live, width, canOpen, onMatch: openMatch, onTable: openTable };
  const says = story(t, nameOf);
  return (
    <View style={[styles.root, { width, alignSelf: 'center' }]}>
      <View style={styles.top}>
        {/* The hill has its champion under the crown, the ladder at its top, Bounty on their poster. */}
        {!inPicture && <Throne t={t} width={width} leagueId={leagueId} nameOf={nameOf} face={module?.ProfileAvatar} />}
        <View style={t.championUserId != null && styles.middle}>
          {(t.championUserId == null || inPicture) && <Text variant="subheading">{says.now}</Text>}
          {/* The ladder says it on the match itself. */}
          {says.then !== '' && (rungs.length === 0 || t.status !== 'live' || group.some((s) => s.winnerId == null)) && <Text muted>{says.then}</Text>}
        </View>
      </View>
      {(t.format === 'lucky_lives' || ladder || bounty) && decider && <StepCard {...on} series={decider} />}
      {t.format === 'lucky_lives' ? <LivesStacks {...on} />
        : ladder ? <LadderPicture {...on} ladder={ladder} note={module?.tournamentSeries?.stepNote} />
        : bounty ? <BountyPicture {...on} bounty={bounty} />
        : hill ? <HillPicture {...on} hill={hill} />
          : t.format === 'double_elim' ? <DoubleElimTree {...on} games={group} rows={rows} />
            : rungs.length > 0 ? <ClimbLadder {...on} rungs={rungs} games={group} rows={rows} />
              : <RobinGrid {...on} games={group} rows={rows} decider={decider} total={group.some((s) => s.stage === 'joust') || t.championUserId == null ? group.filter((s) => s.stage !== 'joust').length + lastRoundGames(t) : group.length} />}
      {!hill && reasons.length > 0 && (
        <View style={styles.reasons}>
          <Text variant="small" muted>Level on wins</Text>
          {reasons.map((x) => <Text key={x} variant="small">{x}</Text>)}
        </View>
      )}

      <Sheet ref={tableSheet} title={t.format === 'king_of_the_hill' ? 'First round' : stage === 'qualifier' ? 'Qualifier' : stage === 'group' ? 'Group stage' : 'Standings'}>
        <View style={styles.card}>
          <StandingsRows t={t} rows={rows} games={group} nameOf={nameOf} scoreLabel={scoreLabel} />
        </View>
        {reasons.map((x) => <Text key={x} variant="small" muted>{x}</Text>)}
        <Text variant="small" muted>{joust ? 'If the top two are level at the end, they play one more game.' : `Level on wins? Their own matches decide, then ${scoreLabel}, then who won last.`}</Text>
      </Sheet>
      {Details && detailsOf && <Details leagueId={leagueId} tournament={t} series={detailsOf} onClose={() => setDetailsOf(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  top: { gap: space.sm },
  middle: { alignItems: 'center' },
  reasons: { gap: 2 },
  card: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
});
