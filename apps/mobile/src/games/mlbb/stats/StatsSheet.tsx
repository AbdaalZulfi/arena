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
  winRateByRole,
  type PlayerLine,
  type StatsMatch,
} from '@arena/shared';
import { Flame, X } from 'lucide-react-native';
import { useCallback, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Worn } from '@/src/core/tags/Worn';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RoleRadar } from '@/src/games/mlbb/stats/RoleRadar';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { useSheetSide } from '@/src/ui/Sheet';
import { useSheetBack } from '@/src/ui/back';
import { Text } from '@/src/ui/Text';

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
  /** Whose page it shows. */
  userId: number | null;
  boot: MlbbBootstrap;
  stats: SeasonStats;
  seasonName: string;
}

/**
 * The Stats detail sheet on phones (PLAN.md 8.4): one player's season. On tablets and desktops the same
 * page opens in a pane beside the list instead. (A rivalry had a page too, dropped 2026-12-19.)
 */
export function StatsSheet({ ref, userId, boot, stats, seasonName }: Props) {
  const insets = useSafeAreaInsets();
  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const back = useSheetBack(close);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );

  const side = useSheetSide();
  return (
    <BottomSheetModal
      style={side}
      ref={ref}
      {...back}
      snapPoints={['92%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        {userId !== null && (
          <View style={styles.face}>
            <PlayerFace userId={userId} name={nameOf(userId)} size={40} crowned={userId === stats.leaderId} />
          </View>
        )}
        <View style={styles.flex}>
          <Worn userId={userId} size={30}>
            <Text variant="heading" numberOfLines={1}>
              {userId !== null ? nameOf(userId) : ''}
              {userId !== null && userId === stats.leaderId ? <Text variant="heading" color={colors.winner}> ♛</Text> : null}
            </Text>
          </Worn>
        </View>
        <IconButton icon={X} label="Close" onPress={close} />
      </View>
      <BottomSheetScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.section }]}>
        {userId !== null && <PlayerView userId={userId} boot={boot} stats={stats} seasonName={seasonName} nameOf={nameOf} />}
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
  // The league's order, so the radar reads the same for every player.
  const roles = boot.roles
    .filter((r) => r.active)
    .map((r) => ({ name: r.name, icon: r.icon, color: r.color, played: byRole.get(r.name)?.played ?? 0, wins: byRole.get(r.name)?.wins ?? 0 }));
  const best = bestStreak(stats.matches, userId);
  const now = currentStreak(stats.matches, userId);

  if (line.played === 0) {
    return <Text muted>{nameOf(userId)} hasn't played in {seasonName} yet.</Text>;
  }

  // Only the stats (owner 2027-01-02: "maybe we don't even need to show the title. We just need to show the
  // stats"): how many they won, their last ten, and how good they are in each role. Titles are in the Hall of Fame.
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      <View style={styles.record} accessible accessibilityLabel={`${line.wins} ${line.wins === 1 ? 'win' : 'wins'}, ${formatWinPct(line.wins, line.played)} won`}>
        <Text fixed style={styles.big} color={userId === stats.leaderId ? colors.winner : colors.text}>
          {line.wins}
          <Text fixed style={styles.bigUnit} color={userId === stats.leaderId ? colors.winner : colors.text}>{line.wins === 1 ? ' win' : ' wins'}</Text>
        </Text>
        <Text muted numeric style={styles.flex}>
          {formatWinPct(line.wins, line.played)} won
        </Text>
        {/* At the right, bare (owner 2026-12-19: "I had fire in my mind, not a card containing the fire"): a
            flame with their biggest win streak, burning while they're on a streak now, and K/D under it. */}
        <View style={styles.aside}>
          {best > 0 && (
            <View style={styles.fire} accessible accessibilityLabel={`Biggest streak: ${best} ${best === 1 ? 'win' : 'wins'} in a row${now >= 2 ? `, on ${now} now` : ''}`}>
              <Flame size={30} strokeWidth={2} color={now >= 2 ? colors.winner : colors.textMuted} fill={now >= 2 ? colors.winner : 'none'} fillOpacity={0.28} />
              <Text fixed style={styles.fireNo} color={now >= 2 ? colors.winner : colors.text}>{best}</Text>
            </View>
          )}
          <Text variant="small" muted accessibilityLabel={`Kills per death: ${formatKd(line.kills, line.deaths)}`}>
            K/D <Text variant="small" style={styles.bold}>{formatKd(line.kills, line.deaths)}</Text>
          </Text>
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
      <RoleRadar roles={roles} width={Math.min(w, 400)} />
    </View>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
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
  bold: { fontFamily: fonts.bold },
  heading: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text, marginTop: space.section },
  record: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, marginTop: space.md },
  big: { fontFamily: fonts.display, fontSize: 72, lineHeight: 68, paddingTop: 8 },
  bigUnit: { fontFamily: fonts.display, fontSize: 30, lineHeight: 68, letterSpacing: 0.4 },
  lights: { flexDirection: 'row', gap: 4, height: 22, marginTop: space.sm },
  light: { flex: 1, borderRadius: 3 },
  win: { backgroundColor: colors.winner },
  loss: { backgroundColor: colors.track },
  none: { borderWidth: 1, borderColor: colors.border },
  aside: { alignItems: 'flex-end', alignSelf: 'center', gap: 2 },
  fire: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fireNo: { fontFamily: fonts.display, fontSize: 36, lineHeight: 36, paddingTop: 4 },
});
