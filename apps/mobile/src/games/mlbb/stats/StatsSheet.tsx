import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import {
  bestStreak,
  currentStreak,
  form,
  formatKd,
  formatWinPct,
  headToHead,
  headToHeadPairs,
  mostPickedHeroes,
  netWins,
  playerHeroes,
  faceHero,
  signatureHero,
  winRateByRole,
  type HeroPicks,
  type PlayerLine,
  type StatsMatch,
} from '@arena/shared';
import { Flame, X } from 'lucide-react-native';
import { useCallback, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { NetWinsChart } from '@/src/games/mlbb/stats/NetWinsChart';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RivalryRow } from '@/src/games/mlbb/stats/RivalryRow';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export type StatsSheetView = { kind: 'player'; userId: number } | { kind: 'rivalries' } | { kind: 'heroes' };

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

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/**
 * The Stats detail sheet (PLAN.md 8.4): one player's season, every rivalry, or every picked hero.
 * One sheet; the overview card that was tapped decides what it shows.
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
    view?.kind === 'player' ? nameOf(view.userId) : view?.kind === 'rivalries' ? 'Rivalries' : 'Most picked heroes';

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={view?.kind === 'player' ? ['92%'] : ['60%', '92%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}>
      <View style={styles.header}>
        {view?.kind === 'player' && (
          <View style={styles.face}>
            <PlayerFace
              name={nameOf(view.userId)}
              hero={(() => {
                const pick = faceHero(stats.matches, view.userId, stats.heroNames, stats.heroRoles);
                return pick ? (boot.heroes.find((h) => h.id === pick.characterId) ?? null) : null;
              })()}
              roles={boot.roles}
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
        {view?.kind === 'rivalries' && <RivalriesView stats={stats} nameOf={nameOf} />}
        {view?.kind === 'heroes' && <HeroesView boot={boot} heroes={mostPickedHeroes(stats.matches, stats.heroNames, 999)} />}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

function PlayerView({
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
  const rank = stats.rows.findIndex((r) => r.userId === userId);
  const line = stats.rows[rank];
  if (!line) return null;
  const strip = form(stats.matches, userId, 10);
  const sig = signatureHero(stats.matches, userId, stats.heroNames, stats.heroRoles);
  const byRole = winRateByRole(stats.matches, userId);
  const roles = boot.roles
    .filter((r) => r.active)
    .map((r) => ({ role: r, rec: byRole.get(r.name) ?? { played: 0, wins: 0 } }))
    .sort((a, b) => b.rec.played - a.rec.played);
  const opponents = stats.ids.filter((id) => id !== userId).map((id) => ({ id, ...headToHead(stats.matches, userId, id) }));
  const heroes = playerHeroes(stats.matches, userId, stats.heroNames, 5);
  const best = bestStreak(stats.matches, userId);
  const now = currentStreak(stats.matches, userId);

  if (line.played === 0) {
    return <Text muted>{nameOf(userId)} hasn't played in {seasonName} yet.</Text>;
  }

  return (
    <>
      <Text muted>
        {ordinal(rank + 1)} of {stats.rows.length} in {seasonName}
      </Text>
      <View style={styles.record}>
        <Text style={styles.big} numeric accessibilityLabel={`${line.wins} wins, ${line.losses} losses`}>
          {line.wins}–{line.losses}
        </Text>
        <Text muted numeric>
          {formatWinPct(line.wins, line.played)} won
        </Text>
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
      <View style={styles.lightLabels}>
        <Text variant="small" muted>
          {strip.length >= 10 ? '10 matches ago' : 'Earlier'}
        </Text>
        <Text variant="small" muted>
          Latest
        </Text>
      </View>

      <View style={styles.streak} accessible accessibilityLabel={`Biggest streak: ${best} wins in a row${now >= 2 ? `. Now on ${now}` : ''}`}>
        <Flame size={iconSize.lg} strokeWidth={iconStroke} color={best > 0 ? colors.winner : colors.textMuted} />
        <View style={styles.flex}>
          <Text style={styles.bold}>
            {best > 0 ? `Biggest streak: ${best} ${best === 1 ? 'win' : 'wins'} in a row` : 'No wins yet'}
          </Text>
          <Text variant="small" muted>
            {now >= 2 ? (now === best ? 'On it right now' : `On a ${now}-win streak right now`) : 'Not on a streak right now'}
          </Text>
        </View>
      </View>

      <View style={styles.tiles}>
        <Tile label="K/D" value={formatKd(line.kills, line.deaths)} />
        <Tile label="Matches" value={String(line.played)} />
        <Tile wide label="Plays most" value={sig ? (stats.heroNames.get(sig.characterId) ?? '–') : '–'} />
      </View>

      <Heading>Season so far</Heading>
      <Text variant="small" muted>
        Wins minus losses after each match
      </Text>
      <NetWinsChart points={netWins(stats.matches, userId)} nameOf={nameOf} playerName={nameOf(userId)} />

      {opponents.length > 0 && (
        <>
          <Heading>Head to head</Heading>
          {opponents.map((o) => (
            <MeterRow
              key={o.id}
              label={nameOf(o.id)}
              share={o.played ? o.aWins / o.played : 0}
              value={o.played ? `${o.aWins}–${o.bWins}` : 'Not played'}
              muted={o.played === 0}
              a11y={`Against ${nameOf(o.id)}: ${o.aWins} wins, ${o.bWins} losses`}
            />
          ))}
        </>
      )}

      <Heading>By role</Heading>
      {roles.map(({ role, rec }) => {
        const Icon = roleIcon(role.icon);
        const lineColor = roleLine(roleFill(role.name, role.color));
        return (
          <MeterRow
            key={role.id}
            label={role.name}
            icon={<Icon size={iconSize.sm} strokeWidth={iconStroke} color={lineColor} />}
            share={rec.played ? rec.wins / rec.played : 0}
            value={rec.played ? `${Math.round((rec.wins / rec.played) * 100)}%` : 'No games'}
            count={rec.played ? `(${rec.played})` : undefined}
            muted={rec.played === 0}
            a11y={`${role.name}: ${rec.wins} wins in ${rec.played}`}
          />
        );
      })}

      {heroes.length > 0 && (
        <>
          <Heading>Top heroes</Heading>
          <HeroesView boot={boot} heroes={heroes} />
        </>
      )}
    </>
  );
}

function RivalriesView({ stats, nameOf }: { stats: SeasonStats; nameOf: (id: number) => string }) {
  const pairs = headToHeadPairs(stats.matches, stats.ids)
    .filter((p) => p.played > 0)
    .sort((a, b) => b.played - a.played);
  if (pairs.length === 0) return <Text muted>No rivalries yet this season.</Text>;
  return (
    <>
      <Text muted>Every pair that has played, most matches first.</Text>
      {pairs.map((p, i) => (
        <View key={`${p.aId}-${p.bId}`} style={i > 0 ? styles.divider : undefined}>
          <RivalryRow {...p} memberIds={stats.ids} nameOf={nameOf} flush />
        </View>
      ))}
    </>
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

function Tile({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={[styles.tile, wide && styles.tileWide]}>
      <Text variant="small" muted>
        {label}
      </Text>
      <Text style={styles.bold} numeric numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Bar({ share }: { share: number }) {
  return (
    <View style={[styles.barTrack, styles.flex]}>
      <View style={{ width: `${Math.round(share * 100)}%`, backgroundColor: colors.winner }} />
    </View>
  );
}

function MeterRow({
  label,
  icon,
  share,
  value,
  count,
  muted,
  a11y,
}: {
  label: string;
  icon?: ReactNode;
  share: number;
  value: string;
  count?: string;
  muted?: boolean;
  a11y: string;
}) {
  return (
    <View style={styles.meter} accessible accessibilityLabel={a11y}>
      <View style={[styles.meterLabel, styles.line]}>
        {icon}
        <Text numberOfLines={1} muted={muted} style={styles.flex}>
          {label}
        </Text>
      </View>
      <Bar share={share} />
      <Text numeric muted={muted} style={styles.meterValue}>
        {value}
        {count ? <Text variant="small" muted>{` ${count}`}</Text> : null}
      </Text>
    </View>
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
  big: { fontFamily: fonts.extraBold, fontSize: 56, lineHeight: 62, letterSpacing: -1 },
  lights: { flexDirection: 'row', gap: 4, height: 22, marginTop: space.sm },
  light: { flex: 1, borderRadius: 3 },
  win: { backgroundColor: colors.winner },
  loss: { backgroundColor: colors.track },
  none: { borderWidth: 1, borderColor: colors.border },
  lightLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, padding: space.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  tiles: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  tileWide: { flex: 1.7 },
  tile: { flex: 1, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  meter: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  meterLabel: { width: 104 },
  meterValue: { width: 76, textAlign: 'right' },
  barTrack: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.track, gap: 2 },
  pairRow: { paddingVertical: space.md, gap: space.sm },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
