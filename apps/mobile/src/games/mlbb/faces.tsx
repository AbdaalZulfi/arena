import { currentStreak, faceHero, formatWinPct, leader, standings, type StatsMatch } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { Flame, Pencil } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type Hero = MlbbBootstrap['heroes'][number];

/** The hero a player picked as their face (user decision 2026-12-12), or null for automatic. */
export function chosenHero(boot: MlbbBootstrap, userId: number): Hero | null {
  const heroId = boot.avatars.find((a) => a.userId === userId)?.heroId;
  return heroId ? (boot.heroes.find((h) => h.id === heroId) ?? null) : null;
}

/**
 * A player's face everywhere (PLAN.md 9.3d): the hero they picked, else the hero they've won with
 * most in these matches (faceHero), else none (their initials).
 */
export function faceOf(boot: MlbbBootstrap, matches: StatsMatch[], userId: number): Hero | null {
  const chosen = chosenHero(boot, userId);
  if (chosen) return chosen;
  const heroNames = new Map(boot.heroes.map((h) => [h.id, h.name]));
  const heroRoles = new Map(boot.heroes.map((h) => [h.id, h.secondaryRole ? [h.primaryRole, h.secondaryRole] : [h.primaryRole]]));
  const pick = faceHero(matches, userId, heroNames, heroRoles);
  return pick ? (boot.heroes.find((h) => h.id === pick.characterId) ?? null) : null;
}

export const asStats = (boot: MlbbBootstrap): StatsMatch[] =>
  boot.matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null }));

/** The glow is a wide, flat ellipse centred on the face, so it never runs off the top of the sheet. */
const GLOW_W = 340;
const GLOW_H = 2 * (space.sm + 56);

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/** A player's avatar on core screens (the profile card): their face this season. */
export function ProfileAvatar({ leagueId, userId, name, size }: { leagueId: number; userId: number; name: string; size: number }) {
  const boot = useMlbbBootstrap(leagueId);
  const hero = useMemo(() => (boot.data ? faceOf(boot.data, asStats(boot.data), userId) : null), [boot.data, userId]);
  return <PlayerFace name={name} hero={hero} roles={boot.data?.roles ?? []} size={size} />;
}

/**
 * The top of the profile sheet (user decision 2026-12-12: "bigger, give it some life"): your hero
 * face, big, with a pencil to pick any hero; your name; and this season at a glance (place, record,
 * win rate, current streak). Amber only for the leader's ring and a live streak.
 */
export function ProfileHero({ leagueId, userId, name, subtitle }: { leagueId: number; userId: number; name: string; subtitle: string }) {
  const { session } = useSession();
  const boot = useMlbbBootstrap(leagueId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const picker = useRef<BottomSheetModal>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const view = useMemo(() => {
    const data = boot.data;
    if (!data) return null;
    const matches = asStats(data);
    const ids = data.core.members.filter((m) => m.active).map((m) => m.userId);
    const rows = standings(matches, ids);
    const rank = rows.findIndex((r) => r.userId === userId);
    return {
      data,
      line: rows[rank] ?? null,
      rank,
      isLeader: leader(rows)?.userId === userId,
      streak: currentStreak(matches, userId),
      face: faceOf(data, matches, userId),
      chosen: chosenHero(data, userId),
      auto: faceOf({ ...data, avatars: [] }, matches, userId),
    };
  }, [boot.data, userId]);

  const save = async (heroId: number | null) => {
    setBusy(true);
    try {
      const { error, response } = await session.client.PUT('/v1/mlbb/me/avatar', { body: { heroId } });
      if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't change your face.") });
      await queryClient.invalidateQueries({ queryKey: ['mlbb'] });
    } catch {
      toast.show({ message: "Couldn't reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const season = view?.data.core.season?.name;
  // A soft glow behind the face in its hero's role colour (role colours are allowed; player colours aren't).
  const glow = view?.face
    ? roleFill(view.face.primaryRole, view.data.roles.find((r) => r.name === view.face!.primaryRole)?.color)
    : null;
  const played = view?.line?.played ?? 0;

  return (
    <View style={styles.root}>
      {glow && (
        <View style={styles.glow} pointerEvents="none">
          <Svg width={GLOW_W} height={GLOW_H}>
            <Defs>
              <RadialGradient id="faceGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={glow} stopOpacity={0.45} />
                <Stop offset="1" stopColor={glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={GLOW_W / 2} cy={GLOW_H / 2} rx={GLOW_W / 2} ry={GLOW_H / 2} fill="url(#faceGlow)" />
          </Svg>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Your hero face, ${view?.face?.name ?? 'none yet'}. Change it`}
        disabled={busy || !view}
        onPress={() => picker.current?.present()}
        style={({ pressed }) => [styles.faceWrap, pressed && styles.pressed]}>
        <PlayerFace name={name} hero={view?.face ?? null} roles={view?.data.roles ?? []} size={112} crowned={view?.isLeader} />
        <View style={styles.pencil}>
          <Pencil size={14} strokeWidth={2.25} color={colors.onAccent} />
        </View>
      </Pressable>

      <View style={styles.names}>
        <Text variant="title" numberOfLines={1} style={styles.center}>
          {view?.isLeader ? '♛ ' : ''}
          {name}
        </Text>
        <Text variant="label" muted numberOfLines={1} style={styles.center}>
          {subtitle}
        </Text>
      </View>

      {view?.chosen ? (
        <View style={styles.faceLine}>
          <Text variant="small" muted>
            Playing as {view.chosen.name}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to automatic face" hitSlop={10} onPress={() => void save(null)}>
            <Text variant="small" style={styles.link}>
              Use auto
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text variant="small" muted style={styles.center}>
          {view?.auto ? `Face: ${view.auto.name}, your top winner. Tap it to pick another.` : 'Tap the circle to pick a hero face.'}
        </Text>
      )}

      {view && (
        <View style={styles.stats} accessible accessibilityLabel={statsLabel(view.rank, view.line, season)}>
          {played === 0 ? (
            <Text muted style={styles.center}>
              No matches in {season ?? 'this season'} yet.
            </Text>
          ) : (
            <>
              <Stat value={ordinal(view.rank + 1)} label="Place" />
              <Stat value={`${view.line!.wins}–${view.line!.losses}`} label="Record" />
              <Stat value={formatWinPct(view.line!.wins, played).replace('.0%', '%')} label="Won" />
              <Stat value={String(view.streak)} label="Streak" hot={view.streak >= 2} />
            </>
          )}
        </View>
      )}

      {view && (
        <HeroPickerSheet
          ref={picker}
          heroes={view.data.heroes}
          roles={view.data.roles}
          roundRole={null}
          playerName={name}
          title="Your hero face"
          selectedId={view.chosen?.id ?? null}
          onPick={(hero) => void save(hero.id)}
        />
      )}
    </View>
  );
}

function statsLabel(rank: number, line: { wins: number; losses: number; played: number } | null, season?: string) {
  if (!line || line.played === 0) return `No matches in ${season ?? 'this season'} yet`;
  return `${ordinal(rank + 1)} in ${season ?? 'the season'}, ${line.wins} wins, ${line.losses} losses`;
}

function Stat({ value, label, hot }: { value: string; label: string; hot?: boolean }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statValue}>
        {hot && <Flame size={15} strokeWidth={2.25} color={colors.winner} />}
        <Text variant="subheading" numeric numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Text variant="small" muted>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.md, paddingTop: space.sm },
  faceWrap: { borderRadius: radius.full },
  glow: { position: 'absolute', top: 0, alignSelf: 'center' },
  pressed: { opacity: 0.8 },
  pencil: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  names: { alignItems: 'center', gap: 2, alignSelf: 'stretch' },
  center: { textAlign: 'center' },
  faceLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  link: { fontFamily: fonts.bold, color: colors.text, textDecorationLine: 'underline' },
  stats: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.md,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
