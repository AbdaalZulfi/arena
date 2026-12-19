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
  type StatsMatch,
} from '@arena/shared';
import { Crown, Flame, X } from 'lucide-react-native';
import { useCallback, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BorderSwatch } from '@/src/core/faces/Face';
import { FRAME_COLOURS, frameColour } from '@/src/core/faces/TitleFrame';
import { useTitleHolds } from '@/src/core/tournaments/api';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RivalryView } from '@/src/games/mlbb/stats/RivalryView';
import { RoleRadar } from '@/src/games/mlbb/stats/RoleRadar';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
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
          <RivalryView r={rivalry(stats.matches, view.aId, view.bId, nameOf)} boot={boot} matches={stats.matches} nameOf={nameOf} />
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
  // The titles they hold now (everyone's holds are public; the cards that come with them are not shown).
  const titles = (useTitleHolds(boot.core.league.id).data ?? []).filter((h) => h.userId === userId && !h.until);
  const rank = stats.rows.findIndex((r) => r.userId === userId);
  const line = stats.rows[rank];
  if (!line) return null;
  const strip = form(stats.matches, userId, 10);
  const byRole = winRateByRole(stats.matches, userId);
  // The wheel's order, so the radar reads the same for every player.
  const roles = boot.roles
    .filter((r) => r.active)
    .map((r) => ({ name: r.name, icon: r.icon, color: r.color, played: byRole.get(r.name)?.played ?? 0, wins: byRole.get(r.name)?.wins ?? 0 }));
  // Every hero they played: the page shows the best three.
  const heroes = playerHeroes(stats.matches, userId, stats.heroNames, 200);
  const best = bestStreak(stats.matches, userId);
  const now = currentStreak(stats.matches, userId);

  if (line.played === 0) {
    return <Text muted>{nameOf(userId)} hasn't played in {seasonName} yet.</Text>;
  }

  // One page, three things (owner 2026-12-19: the old one was a long run of meters and a line chart): where
  // they stand in wins, how good they are in each role, and the heroes they play.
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
      <RoleRadar roles={roles} size={Math.min(w, 340)} />

      {titles.length > 0 && (
        <>
          <Heading>Titles held</Heading>
          {/* Each title as a plate in its own colour with its border as a medallion (owner 2026-12-19: loved
              the idea, found plain lines "super ugly"). */}
          <View style={styles.titlePlates}>
            {titles.map((t) => {
              const hue = t.frame ? FRAME_COLOURS[frameColour(t.frame.colour)] : null;
              return (
                <View key={t.titleId} style={[styles.titlePlate, hue && { borderColor: hue.mid, backgroundColor: `${hue.mid}22` }]}
                  accessible accessibilityLabel={`${t.title}${t.defences > 0 ? `, defended ${t.defences} ${t.defences === 1 ? 'time' : 'times'}` : ''}`}>
                  {/* A title without a border of its own: a plain crown in its place, so the plates line up. */}
                  {t.frame ? <BorderSwatch frame={t.frame} size={60} /> : (
                    <View style={styles.titleMark}>
                      <Crown size={26} strokeWidth={1.75} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <Text fixed style={styles.titleName} numberOfLines={2}>
                      {t.title}
                    </Text>
                    {t.defences > 0 && (
                      <Text variant="small" muted>
                        {t.defences} {t.defences === 1 ? 'defence' : 'defences'}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}

      {heroes.length > 0 && (
        <>
          <Heading>Top heroes</Heading>
          <HeroesView boot={boot} heroes={heroes} width={w} />
        </>
      )}
    </View>
  );
}

/**
 * A player's best three heroes of the season, side by side (owner 2026-12-19: "just list 3 top heroes"; a
 * list of five with bars before): the heroes they've won most with (then picked most), each as its
 * portrait with its name and wins.
 */
function HeroesView({ boot, heroes, width }: { boot: MlbbBootstrap; heroes: HeroPicks[]; width: number }) {
  const best = [...heroes].sort((a, b) => b.wins - a.wins || b.picks - a.picks).slice(0, 3);
  const tile = Math.floor(Math.min(104, (width - space.sm * 2) / 3 - space.md * 2));
  if (best.length === 0 || tile <= 0) return null;
  return (
    <View style={styles.heroes}>
      {best.map((h) => {
        const hero = boot.heroes.find((x) => x.id === h.characterId);
        const role = boot.roles.find((r) => r.name === hero?.primaryRole);
        const name = hero?.name ?? '?';
        return (
          <View key={h.characterId} style={styles.hero} accessible accessibilityLabel={`${name}: ${h.wins} ${h.wins === 1 ? 'win' : 'wins'} in ${h.picks}`}>
            <HeroTile name={name} fill={roleFill(hero?.primaryRole ?? '', role?.color)} icon={role?.icon} size={tile} portraitId={hero?.hasPortrait ? hero.id : null} />
            <Text variant="label" numberOfLines={1} style={styles.bold}>
              {name}
            </Text>
            <Text variant="small" muted numberOfLines={1}>
              {h.wins} {h.wins === 1 ? 'win' : 'wins'}
            </Text>
          </View>
        );
      })}
    </View>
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
  bold: { fontFamily: fonts.bold },
  heading: { marginTop: space.section },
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
  titlePlates: { gap: space.sm, marginTop: space.sm },
  titlePlate: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, paddingRight: space.md, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  titleMark: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  titleName: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 0.4, color: colors.text },
  heroes: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  hero: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: space.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
});
