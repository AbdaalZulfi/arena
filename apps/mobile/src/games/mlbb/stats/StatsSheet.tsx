import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { bestStreak,
  currentStreak,
  form,
  formatKd,
  formatWinPct,
  playerHeroes,
  rivalry,
  type HeroPicks,
  winRateByRole,
  type PlayerLine,
  ordinal,
  type StatsMatch,
} from '@arena/shared';
import { Flame, X } from 'lucide-react-native';
import { useCallback, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RivalryView } from '@/src/games/mlbb/stats/RivalryView';
import { RoleRadar } from '@/src/games/mlbb/stats/RoleRadar';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill } from '@/src/ui/roleIcons';
import { useSheetSide } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

export type StatsSheetView = { kind: 'player'; userId: number } | { kind: 'rivalry'; aId: number; bId: number };

export interface SeasonStats {
  matches: StatsMatch[];
  ids: number[];
  rows: PlayerLine[];
  leaderId: number | null;
  heroNames: Map<number, string>;
  /** Each hero's one or two roles (signatureHero's tie-break). */
  heroRoles: Map<number, string[]>;
}

interface Props {
  ref: Ref<BottomSheetModal>;
  view: StatsSheetView | null;
  boot: MlbbBootstrap;
  stats: SeasonStats;
  seasonName: string;
}

/**
 * The Stats detail sheet on phones (PLAN.md 8.4): one player's season, or one rivalry. On tablets and
 * desktops the same views open in a pane beside the list instead.
 */
export function StatsSheet({ ref, view, boot, stats, seasonName }: Props) {
  const insets = useSafeAreaInsets();
  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );

  const title =
    view?.kind === 'player' ? nameOf(view.userId) : view ? `${nameOf(view.aId)} vs ${nameOf(view.bId)}` : '';

  const side = useSheetSide();
  return (
    <BottomSheetModal
      style={side}
      ref={ref}
      snapPoints={['92%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        {view?.kind === 'player' && (
          <View style={styles.face}>
            <PlayerFace
              userId={view.userId}
              name={nameOf(view.userId)}
              size={40}
              crowned={view.userId === stats.leaderId}
            />
          </View>
        )}
        <Text variant="heading" style={styles.flex} numberOfLines={1}>
          {title}
          {view?.kind === 'player' && view.userId === stats.leaderId ? <Text variant="heading" color={colors.winner}> ♛</Text> : null}
        </Text>
        <IconButton icon={X} label="Close" onPress={close} />
      </View>
      <BottomSheetScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.section }]}>
        {view?.kind === 'player' && <PlayerView userId={view.userId} boot={boot} stats={stats} seasonName={seasonName} nameOf={nameOf} />}
        {view?.kind === 'rivalry' && (
          <RivalryView r={rivalry(stats.matches, view.aId, view.bId, nameOf)} boot={boot} nameOf={nameOf} />
        )}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

export function PlayerView({
  userId,
  boot,
  stats,
  seasonName,
  nameOf,
}: {
  userId: number;
  boot: MlbbBootstrap;
  stats: SeasonStats;
  seasonName: string;
  nameOf: (id: number) => string;
}) {
  const [w, setW] = useState<number>(0);
  const rank = stats.rows.findIndex((r) => r.userId === userId);
  const line = stats.rows[rank];
  if (!line) return null;
  const strip = form(stats.matches, userId, 10);
  const byRole = winRateByRole(stats.matches, userId);
  // The wheel's order, so the radar reads the same for every player.
  const roles = boot.roles
    .filter((r) => r.active)
    .map((r) => ({ name: r.name, icon: r.icon, color: r.color, played: byRole.get(r.name)?.played ?? 0, wins: byRole.get(r.name)?.wins ?? 0 }));
  const heroes = playerHeroes(stats.matches, userId, stats.heroNames, 5);
  const best = bestStreak(stats.matches, userId);
  const now = currentStreak(stats.matches, userId);

  if (line.played === 0) {
    return <Text muted>{nameOf(userId)} hasn't played in {seasonName} yet.</Text>;
  }

  // One page, three things (owner 2026-12-19: the old one was a long run of meters and a line chart): where
  // they stand in wins, how good they are in each role, and the heroes they play.
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      <Text muted>
        {ordinal(rank + 1)} of {stats.rows.length} in {seasonName}
      </Text>
      <View style={styles.record} accessible accessibilityLabel={`${line.wins} ${line.wins === 1 ? 'win' : 'wins'}, ${formatWinPct(line.wins, line.played)} won`}>
        <Text fixed style={styles.big} color={userId === stats.leaderId ? colors.winner : colors.text}>
          {line.wins}
          <Text fixed style={styles.bigUnit} color={userId === stats.leaderId ? colors.winner : colors.text}>{line.wins === 1 ? ' win' : ' wins'}</Text>
        </Text>
        <Text muted numeric style={styles.flex}>
          {formatWinPct(line.wins, line.played)} won
        </Text>
        {/* Two small badges at the right (owner 2026-12-19: no row of tiles): the biggest win streak as a flame,
            lit while they're on a streak now, and kills per death. */}
        <View style={styles.badges}>
          {best > 0 && (
            <View style={styles.badge} accessible accessibilityLabel={`Biggest streak: ${best} ${best === 1 ? 'win' : 'wins'} in a row${now >= 2 ? `, on ${now} now` : ''}`}>
              <Flame size={iconSize.sm} strokeWidth={iconStroke} color={now >= 2 ? colors.winner : colors.textMuted} />
              <Text fixed style={styles.badgeNo}>{best}</Text>
            </View>
          )}
          <View style={styles.badge} accessible accessibilityLabel={`Kills per death: ${formatKd(line.kills, line.deaths)}`}>
            <Text variant="small" muted>K/D</Text>
            <Text fixed style={styles.badgeNo}>{formatKd(line.kills, line.deaths)}</Text>
          </View>
        </View>
      </View>

      <View
        style={styles.lights}
        accessible
        accessibilityLabel={`Last ${strip.length}, oldest first: ${strip.map((r) => (r === 'W' ? 'won' : 'lost')).join(', ')}`}>
        {Array.from({ length: 10 }, (_, k) => {
          const res = strip[k - (10 - strip.length)];
          return <View key={k} style={[styles.light, res === 'W' ? styles.win : res === 'L' ? styles.loss : styles.none]} />;
        })}
      </View>

      <Heading>Win rate by role</Heading>
      <RoleRadar roles={roles} size={Math.min(w, 340)} />

      {heroes.length > 0 && (
        <>
          <Heading>Top heroes</Heading>
          <HeroesView boot={boot} heroes={heroes} />
        </>
      )}
    </View>
  );
}

function HeroesView({ boot, heroes }: { boot: MlbbBootstrap; heroes: HeroPicks[] }) {
  if (heroes.length === 0) return <Text muted>No heroes recorded this season.</Text>;
  const max = heroes[0]!.picks;
  return (
    <>
      {heroes.map((h, i) => {
        const hero = boot.heroes.find((x) => x.id === h.characterId);
        const role = boot.roles.find((r) => r.name === hero?.primaryRole);
        const name = hero?.name ?? '?';
        return (
          <View
            key={h.characterId}
            style={[styles.heroRow, i > 0 && styles.divider]}
            accessible
            accessibilityLabel={`${name}: ${h.picks} picks, ${h.wins} won`}>
            <HeroTile name={name} fill={roleFill(hero?.primaryRole ?? '', role?.color)} icon={role?.icon} size={36} portraitId={hero?.hasPortrait ? hero.id : null} />
            <View style={[styles.flex, styles.gapXs]}>
              <View style={styles.line}>
                <Text variant="label" style={styles.flex} numberOfLines={1}>
                  {name}
                </Text>
                <Text variant="small" muted numeric>
                  {h.picks} {h.picks === 1 ? 'pick' : 'picks'}, {h.wins} won
                </Text>
              </View>
              <View style={[styles.barTrack, { width: `${(h.picks / max) * 100}%` }]}>
                <View style={{ flex: h.wins, backgroundColor: colors.winner }} />
                <View style={{ flex: h.picks - h.wins, backgroundColor: colors.track }} />
              </View>
            </View>
          </View>
        );
      })}
    </>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Text variant="subheading" accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.edge, paddingRight: space.sm },
  face: { marginRight: space.md },
  body: { paddingHorizontal: space.edge, gap: space.xs },
  flex: { flex: 1 },
  gapXs: { gap: space.xs },
  bold: { fontFamily: fonts.bold },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  heading: { marginTop: space.section },
  record: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, marginTop: space.md },
  big: { fontFamily: fonts.display, fontSize: 72, lineHeight: 68, paddingTop: 8 },
  bigUnit: { fontFamily: fonts.display, fontSize: 30, lineHeight: 68, letterSpacing: 0.4 },
  lights: { flexDirection: 'row', gap: 4, height: 22, marginTop: space.sm },
  light: { flex: 1, borderRadius: 3 },
  win: { backgroundColor: colors.winner },
  loss: { backgroundColor: colors.track },
  none: { borderWidth: 1, borderColor: colors.border },
  badges: { flexDirection: 'row', gap: space.sm, alignSelf: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: space.sm, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  badgeNo: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22, paddingTop: 2, color: colors.text },
  barTrack: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.track, gap: 2 },
  pairRow: { paddingVertical: space.md, gap: space.sm },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
