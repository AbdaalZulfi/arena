import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { leader, recordBook, rivalries, standings, winsToMoveUp } from '@arena/shared';
import { useRouter } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SeasonPicker, seasonLabel } from '@/src/core/league/SeasonPicker';
import { SeasonBand } from '@/src/core/season/SeasonBand';
import { useSession } from '@/src/core/session/SessionProvider';
import { GuestNote } from '@/src/core/shell/GuestNote';
import { useTournaments } from '@/src/core/tournaments/api';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import { faceOf as heroFace, seasonHeroOf } from '@/src/games/mlbb/faces';
import { Board } from '@/src/games/mlbb/stats/Board';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RecordBook } from '@/src/games/mlbb/stats/RecordBook';
import { RivalryRow, RivalryView } from '@/src/games/mlbb/stats/RivalryView';
import { PlayerView, StatsSheet, type SeasonStats, type StatsSheetView } from '@/src/games/mlbb/stats/StatsSheet';
import type { ModuleScreenProps } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';
import { asStats } from '@/src/games/mlbb/asStats';
import { Text } from '@/src/ui/Text';


/**
 * MLBB Stats (PLAN.md 8.4, redone 2026-12-17): the board (the leader, then what it takes each player to
 * move up), every rivalry, and the season's record book. On phones a rivalry or player opens
 * in a sheet; on tablets and desktops in a pane beside the list.
 */
export function StatsScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const router = useRouter();
  // Guests see the standings only (owner 2026-12-18: a taste, not everything).
  const guest = !useSession().me;
  const { size, desktop, wide, gutter, pageWidth } = useLayout();
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [view, setView] = useState<StatsSheetView | null>(null);
  const sheet = useRef<BottomSheetModal>(null);
  const selectedSeason = seasonId ?? boot.data?.core.season?.id ?? null;
  const season = useSeasonMatches(leagueId, boot.data, selectedSeason);
  const tournaments = useTournaments(leagueId);

  const stats = useMemo<SeasonStats | null>(() => {
    const data = boot.data;
    if (!data || !season.matches) return null;
    const matches = asStats(season.matches);
    const ids = [...data.core.members]
      .filter((m) => m.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((m) => m.userId);
    // An ended season's champion is stored; they lead even when two finished level.
    const champion = data.core.seasons.find((s) => s.id === selectedSeason)?.championUserId ?? null;
    const table = standings(matches, ids);
    const rows = [...table.filter((r) => r.userId === champion), ...table.filter((r) => r.userId !== champion)];
    return {
      matches,
      ids,
      rows,
      leaderId: leader(rows)?.userId ?? null,
      heroNames: new Map(data.heroes.map((h) => [h.id, h.name])),
      heroRoles: new Map(data.heroes.map((h) => [h.id, h.secondaryRole ? [h.primaryRole, h.secondaryRole] : [h.primaryRole]])),
    };
  }, [boot.data, season.matches, selectedSeason]);

  useHeaderSlot(
    {
      subtitle: boot.data ? seasonLabel(boot.data.core.seasons, selectedSeason) : null,
      actions: boot.data ? <SeasonPicker variant="icon" seasons={boot.data.core.seasons} selectedId={selectedSeason ?? 0} onSelect={setSeasonId} /> : null,
    },
    [selectedSeason, boot.data?.core.seasons.length],
  );

  const nameOf = (id: number) => boot.data?.core.members.find((m) => m.userId === id)?.name ?? '?';
  const pairs = useMemo(() => (stats ? rivalries(stats.matches, stats.ids, nameOf) : []), [stats]); // eslint-disable-line react-hooks/exhaustive-deps
  // The season's own records (owner 2026-12-18: "it is supposed to be per season"), the season picked.
  const records = useMemo(() => (stats ? recordBook(stats.matches, stats.ids) : []), [stats]);

  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView title="Couldn't load the league" message="Check your connection." action={{ label: 'Try again', onPress: () => void boot.refetch() }} />;
  const data = boot.data;
  const picked = data.core.seasons.find((s) => s.id === selectedSeason);
  const seasonName = picked?.name ?? 'this season';
  const champion = picked?.championUserId ?? null;
  // When the current season ends, with a live countdown (user decision 2026-12-17); its last week adds
  // what second place needs to take it.
  // Overtime: every live tournament's series, played or still to play (any of them holds the season).
  const live = tournaments.data?.filter((t) => t.status === 'live') ?? [];
  const overtime = live.length > 0 ? { played: live.reduce((n, t) => n + t.series.filter((x) => x.winnerId != null).length, 0), total: live.reduce((n, t) => n + t.series.length, 0) } : null;
  const [first1, second] = stats?.rows ?? [];
  const need = first1 && second && stats ? winsToMoveUp(stats.matches, second.userId, first1.userId) : 0;
  const band = picked?.current ? (
    <SeasonBand
      name={picked.name}
      endsAt={picked.endsAt}
      endedAt={picked.endedAt}
      overtime={overtime}
      bleed={wide ? 0 : gutter}
      race={need > 0 && second && first1 ? `${nameOf(second.userId)} needs ${need} ${need === 1 ? 'win' : 'wins'} over ${nameOf(first1.userId)} to take it.` : null}
    />
  ) : null;
  // A player's face: the hero they picked, else the one they've won with most this season.
  const faceOf = (userId: number) => (stats ? heroFace(data, stats.matches, userId) : null);

  // Big screens: what's open sits beside the list, the first rivalry until something is picked, and again
  // when the pick isn't in the season on screen (another season was picked since).
  const first = pairs[0];
  const stillHere = (v: StatsSheetView) =>
    v.kind === 'rivalry' ? pairs.some((p) => p.aId === v.aId && p.bId === v.bId) : !!stats?.rows.some((r) => r.userId === v.userId);
  const shown: StatsSheetView | null = view && (!wide || stillHere(view)) ? view : wide && first ? { kind: 'rivalry', aId: first.aId, bId: first.bId } : null;
  const open = (v: StatsSheetView) => {
    setView(v);
    if (!wide) sheet.current?.present();
  };
  const isOn = (v: StatsSheetView) =>
    wide && !!shown && (shown.kind === 'rivalry' && v.kind === 'rivalry' ? shown.aId === v.aId && shown.bId === v.bId : shown.kind === 'player' && v.kind === 'player' && shown.userId === v.userId);

  const book = guest ? null : <RecordBook records={records} nameOf={nameOf} faceOf={faceOf} roles={data.roles} columns={size === 'tablet' ? 2 : 1} />;
  const cards = size === 'tablet' && pairs.length <= 3;
  const list = !guest && pairs.length > 0 && (
    <View>
      <Text fixed accessibilityRole="header" style={styles.title}>
        Rivalries
      </Text>
      {/* Phones: the strips run to the window's edges, as the board above them does. */}
      <View style={cards ? styles.cards : !wide ? { marginHorizontal: -gutter } : undefined}>
        {pairs.map((r) => {
          const v: StatsSheetView = { kind: 'rivalry', aId: r.aId, bId: r.bId };
          // In a rivalry a player's hero is the one they've beaten the other with most (the season's rule, over their matches).
          const theirs = stats ? stats.matches.filter((x) => (x.player1Id === r.aId && x.player2Id === r.bId) || (x.player1Id === r.bId && x.player2Id === r.aId)) : [];
          return (
            <RivalryRow key={`${r.aId}-${r.bId}`} r={r} nameOf={nameOf} faceOf={cards ? faceOf : (id) => seasonHeroOf(data, theirs, id)} roles={data.roles} card={cards} selected={isOn(v)} onPress={() => open(v)} />
          );
        })}
      </View>
    </View>
  );

  const pane = !guest && wide && stats && shown && (
    <View style={styles.pane}>
      {shown.kind === 'rivalry' ? (
        (() => {
          const r = pairs.find((p) => p.aId === shown.aId && p.bId === shown.bId);
          return r ? <RivalryView r={r} boot={data} nameOf={nameOf} faceOf={faceOf} wide /> : null;
        })()
      ) : (
        <View style={styles.playerPane}>
          <View style={styles.paneHead}>
            <PlayerFace userId={shown.userId} name={nameOf(shown.userId)} size={44} crowned={shown.userId === stats.leaderId} />
            <Text variant="heading" numberOfLines={1}>
              {nameOf(shown.userId)}
            </Text>
          </View>
          <PlayerView userId={shown.userId} boot={data} stats={stats} seasonName={seasonName} nameOf={nameOf} />
        </View>
      )}
    </View>
  );

  return (
    <>
      <ScrollView contentContainerStyle={[styles.root, { paddingHorizontal: gutter }, wide && styles.rootWide]}>
        {band}
        {!stats && season.failed ? (
          <StateView title="Couldn't load that season" message="Check your connection." action={{ label: 'Try again', onPress: season.retry }} />
        ) : !stats ? (
          <StateView loading />
        ) : stats.matches.length === 0 ? (
          <>
            <EmptyState actionLargeOnly icon={Trophy} title={`No matches in ${seasonName} yet`} body="Play a match to start the standings." action={{ label: 'Go to the wheel', onPress: () => router.navigate('/') }} />
            {book}
          </>
        ) : (
          <>
            <Board
              rows={stats.rows}
              matches={stats.matches}
              champion={champion}
              nameOf={nameOf}
              faceOf={(userId) => seasonHeroOf(data, stats.matches, userId)}
              roles={data.roles}
              selectedId={wide && shown?.kind === 'player' ? shown.userId : null}
              onOpen={(userId) => (guest ? undefined : open({ kind: 'player', userId }))}
            />
            {guest && <GuestNote text="Sign in for rivalries, the record book and every player's season." />}
            {desktop ? (
              <View style={styles.columns}>
                <View style={[styles.side, pageWidth < 1100 && styles.sideSlim]}>
                  {list}
                  {book}
                </View>
                <View style={styles.flex}>{pane}</View>
              </View>
            ) : (
              <>
                {list}
                {pane}
                {book}
              </>
            )}
          </>
        )}
      </ScrollView>
      {stats && !wide && !guest && <StatsSheet ref={sheet} view={view} boot={data} stats={stats} seasonName={seasonName} />}
    </>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: space.section * 2, gap: 28, flexGrow: 1 },
  rootWide: { paddingTop: space.sm, maxWidth: 1360, width: '100%', alignSelf: 'center' },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text, marginBottom: space.md },
  cards: { flexDirection: 'row', gap: 10 },
  columns: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  side: { width: 400, gap: 32 },
  sideSlim: { width: 340 },
  flex: { flex: 1 },
  pane: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, overflow: 'hidden' },
  playerPane: { padding: 24, gap: space.md },
  paneHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
});
