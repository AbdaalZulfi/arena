import { currentStreak, faceHero, formatWinPct, leader, ordinal, standings, type StatsMatch } from '@arena/shared';
import { Flame, Pencil, Trash2 } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Face } from '@/src/core/faces/Face';
import { useFaceActions } from '@/src/core/faces/FaceActions';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { asStats } from '@/src/games/mlbb/asStats';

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



/** A player's avatar on core screens (the profile card): their face this season. */
export function ProfileAvatar({ userId, name, size }: { leagueId: number; userId: number; name: string; size: number }) {
  return <Face userId={userId} name={name} size={size} />;
}

/**
 * The top of the profile sheet (user decision 2026-12-12: "bigger, give it some life"): your face, big;
 * your name; and this season at a glance (place, record, win rate, current streak). Everything about
 * your face is done right here (owner 2026-12-18: no sheet for it): tap it for a new photo, the bin
 * removes the photo, and the borders you've earned sit under your name to tap. Amber only for the
 * leader's ring and a live streak.
 */
export function ProfileHero({ leagueId, userId, name, subtitle }: { leagueId: number; userId: number; name: string; subtitle: string }) {
  const boot = useMlbbBootstrap(leagueId);
  const face = useFaceActions(leagueId);

  const view = useMemo(() => {
    const data = boot.data;
    if (!data) return null;
    const matches = asStats(data.matches);
    const ids = data.core.members.filter((m) => m.active).map((m) => m.userId);
    const rows = standings(matches, ids);
    const rank = rows.findIndex((r) => r.userId === userId);
    return {
      data,
      line: rows[rank] ?? null,
      rank,
      isLeader: leader(rows)?.userId === userId,
      streak: currentStreak(matches, userId),
    };
  }, [boot.data, userId]);

  const season = view?.data.core.season?.name;
  const played = view?.line?.played ?? 0;

  return (
    <View style={styles.root}>
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={face.changePhoto}
          style={({ pressed }) => [styles.faceWrap, pressed && styles.pressed]}>
          <Face userId={userId} name={name} size={148} crowned={view?.isLeader} frame={face.frame} />
          <View style={[styles.badge, styles.pencil]}>
            <Pencil size={14} strokeWidth={2.25} color={colors.onAccent} />
          </View>
        </Pressable>
        {face.removePhoto && (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={8} onPress={face.removePhoto}
            style={({ pressed }) => [styles.badge, styles.bin, pressed && styles.pressed]}>
            <Trash2 size={14} strokeWidth={2.25} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={styles.names}>
        <Text variant="title" numberOfLines={1} style={styles.center}>
          {view?.isLeader ? '♛ ' : ''}
          {name}
        </Text>
        <Text variant="label" muted numberOfLines={1} style={styles.center}>
          {subtitle}
        </Text>
      </View>

      {face.borders}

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
      {face.cropper}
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
  badge: {
    position: 'absolute',
    bottom: 2,
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.surface,
  },
  pencil: { right: 2, backgroundColor: colors.accent },
  bin: { left: 2, backgroundColor: colors.surfaceRaised },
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
