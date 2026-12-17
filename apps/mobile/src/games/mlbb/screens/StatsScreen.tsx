import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import {
  formatWinPct,
  headToHeadPairs,
  currentStreak,
  leader,
  mostPickedHeroes,
  race,
  standings,
  type StatsMatch,
} from '@arena/shared';
import { useRouter } from 'expo-router';
import { ChevronRight, Flame, Trophy } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SeasonPicker, seasonLabel } from '@/src/core/league/SeasonPicker';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { Podium } from '@/src/games/mlbb/stats/Podium';
import { RaceChart } from '@/src/games/mlbb/stats/RaceChart';
import { faceOf as heroFace } from '@/src/games/mlbb/faces';
import { RivalryRow } from '@/src/games/mlbb/stats/RivalryRow';
import { StatsSheet, type SeasonStats, type StatsSheetView } from '@/src/games/mlbb/stats/StatsSheet';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** A streak of one win isn't a streak. */
const MIN_STREAK = 2;
const TOP_RIVALRIES = 2;
const TOP_HEROES = 4;

/**
 * MLBB Stats overview (PLAN.md 8.4). Every card grows by at most one row per player, or not at
 * all; the detail lives in bottom sheets: a player's season, every rivalry, every picked hero.
 */
export function StatsScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const router = useRouter();
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [view, setView] = useState<StatsSheetView | null>(null);
  const sheet = useRef<BottomSheetModal>(null);
  const selectedSeason = seasonId ?? boot.data?.core.season?.id ?? null;
  const season = useSeasonMatches(leagueId, boot.data, selectedSeason);

  const stats = useMemo<SeasonStats | null>(() => {
    const data = boot.data;
    if (!data || !season.matches) return null;
    const matches: StatsMatch[] = season.matches.map((m) => ({
      ...m,
      role: m.role ?? null,
      character1Id: m.character1Id ?? null,
      character2Id: m.character2Id ?? null,
    }));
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

  const raceData = useMemo(() => (stats ? race(stats.matches, stats.ids) : null), [stats]);
  useHeaderSlot(
    {
      subtitle: boot.data ? seasonLabel(boot.data.core.seasons, selectedSeason) : null,
      actions: boot.data ? <SeasonPicker variant="icon" seasons={boot.data.core.seasons} selectedId={selectedSeason ?? 0} onSelect={setSeasonId} /> : null,
    },
    [selectedSeason, boot.data?.core.seasons.length],
  );

  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView title="Couldn't load the league" message="Check your connection." action={{ label: 'Try again', onPress: () => void boot.refetch() }} />;
  const data = boot.data;
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';
  const seasonName = data.core.seasons.find((s) => s.id === selectedSeason)?.name ?? 'this season';
  const champion = data.core.seasons.find((s) => s.id === selectedSeason)?.championUserId;
  const open = (v: StatsSheetView) => {
    setView(v);
    sheet.current?.present();
  };

  const pairs = stats
    ? headToHeadPairs(stats.matches, stats.ids)
        .filter((p) => p.played > 0)
        .sort((a, b) => b.played - a.played)
    : [];
  const heroes = stats ? mostPickedHeroes(stats.matches, stats.heroNames, 999) : [];
  // A player's face: the hero they picked, else the one they've won with most this season.
  const faceOf = (userId: number) => (stats ? heroFace(data, stats.matches, userId) : null);
  const standingIds = stats?.rows.map((r) => r.userId) ?? [];


  return (
    <>
      <ScrollView contentContainerStyle={[styles.root, styles.grow]}>
        {!stats ? (
          <StateView loading />
        ) : stats.matches.length === 0 ? (
          <EmptyState fill actionLargeOnly icon={Trophy} title={`No matches in ${seasonName} yet`} body="Play a match to start the standings." action={{ label: 'Go to the wheel', onPress: () => router.navigate('/') }} />
        ) : (
          <>
            <Card title={champion ? `♛ ${nameOf(champion)}, ${seasonName} champion` : 'Standings'}>
              <Podium
                rows={stats.rows.slice(0, 3)}
                matches={stats.matches}
                leaderId={stats.leaderId}
                nameOf={nameOf}
                faceOf={faceOf}
                roles={data.roles}
                onOpen={(userId) => open({ kind: 'player', userId })}
              />
              {stats.rows.slice(3).map((r, j) => {
                const i = j + 3;
                const streak = currentStreak(stats.matches, r.userId);
                const onFire = streak >= MIN_STREAK;
                return (
                  <Pressable
                    key={r.userId}
                    accessibilityRole="button"
                    accessibilityLabel={`${i + 1}, ${nameOf(r.userId)}, ${formatWinPct(r.wins, r.played)} win rate${onFire ? `, won the last ${streak}` : ''}. Open ${nameOf(r.userId)}'s stats`}
                    onPress={() => open({ kind: 'player', userId: r.userId })}
                    style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
                    <Text numeric muted style={styles.rank}>
                      {i + 1}
                    </Text>
                    <PlayerFace name={nameOf(r.userId)} hero={faceOf(r.userId)} roles={data.roles} size={36} />
                    <View style={styles.flex}>
                      <View style={styles.nameLine}>
                        <Text style={styles.bold} numberOfLines={1}>
                          {nameOf(r.userId)}
                          {stats.leaderId === r.userId ? <Text color={colors.winner}> ♛</Text> : null}
                        </Text>
                        {onFire && (
                          <View style={styles.fire}>
                            <Flame size={14} strokeWidth={2} color={colors.winner} />
                            <Text variant="small" numeric style={styles.bold}>
                              {streak}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <Text numeric muted>
                      {formatWinPct(r.wins, r.played)}
                    </Text>
                    <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                  </Pressable>
                );
              })}
            </Card>

            {raceData && raceData.matchNos.length >= 2 && (
              <Card title="Season race">
                <RaceChart race={raceData} memberIds={stats.ids} standingIds={standingIds} nameOf={nameOf} />
              </Card>
            )}

            {pairs.length > 0 && (
              <Card
                title="Rivalries"
                more={pairs.length > TOP_RIVALRIES ? `See all ${pairs.length}` : 'See all'}
                onMore={() => open({ kind: 'rivalries' })}>
                {pairs.slice(0, TOP_RIVALRIES).map((p) => (
                  <View key={`${p.aId}-${p.bId}`} style={styles.divider}>
                    <RivalryRow {...p} memberIds={stats.ids} nameOf={nameOf} />
                  </View>
                ))}
              </Card>
            )}

            {heroes.length > 0 && (
              <Card title="Most picked" more="See all" onMore={() => open({ kind: 'heroes' })}>
                <View style={[styles.heroes, styles.divider]}>
                  {heroes.slice(0, TOP_HEROES).map((h) => {
                    const hero = data.heroes.find((x) => x.id === h.characterId);
                    const role = data.roles.find((r) => r.name === hero?.primaryRole);
                    const name = hero?.name ?? '?';
                    return (
                      <View key={h.characterId} style={styles.hero} accessible accessibilityLabel={`${name}, ${h.picks} picks`}>
                        <HeroTile name={name} fill={roleFill(hero?.primaryRole ?? '', role?.color)} icon={role?.icon} size={44} portraitId={hero?.hasPortrait ? hero.id : null} />
                        <Text variant="small" numberOfLines={1}>
                          {name}
                        </Text>
                        <Text variant="small" muted numeric>
                          {h.picks} {h.picks === 1 ? 'pick' : 'picks'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Card>
            )}
          </>
        )}
      </ScrollView>
      {stats && <StatsSheet ref={sheet} view={view} boot={data} stats={stats} seasonName={seasonName} />}
    </>
  );
}

function Card({ title, more, onMore, children }: { title: string; more?: string; onMore?: () => void; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {more && onMore && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${more}: ${title}`} onPress={onMore} hitSlop={8} style={styles.more}>
            <Text variant="label" muted>
              {more}
            </Text>
            <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section, gap: space.md },
  grow: { flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: space.md, minHeight: space.touch },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: space.touch },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 },
  pressed: { backgroundColor: colors.surfaceRaised },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rank: { width: 14 },
  flex: { flex: 1 },
  gapSm: { gap: space.sm },
  bold: { fontFamily: fonts.bold },
  strip: { flexDirection: 'row', gap: 2, width: 120, height: 4, marginTop: 6 },
  cell: { flex: 1, borderRadius: 2 },
  win: { backgroundColor: colors.winner },
  loss: { backgroundColor: colors.track },
  none: { borderWidth: 1, borderColor: colors.border },
  score: { alignItems: 'flex-end' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fire: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  track: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.track },
  heroes: { flexDirection: 'row', paddingHorizontal: space.md, paddingVertical: space.md },
  hero: { flex: 1, alignItems: 'center', gap: 2 },
});
