import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { nextSeries, seriesLabel, type Tournament } from '@/src/core/tournaments/api';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useBans, useLockHero, useMyHand } from '@/src/games/mlbb/tournaments/api';
import { BannedHeroes } from '@/src/games/mlbb/tournaments/BannedHeroes';
import { colors, iconStroke, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/**
 * The MLBB part of a tournament page (PLAN.md milestone 15, slice 2b): the banned heroes, and your
 * private hand for your next match, where you lock the hero you'll play.
 */
export function TournamentPanel({ leagueId, tournament: t, myId }: { leagueId: number; tournament: Tournament; myId: number | null }) {
  const boot = useMlbbBootstrap(leagueId);
  const bans = useBans(leagueId, t.id);
  const mine = myId !== null ? nextSeries(t, myId) : null;
  const myNext = mine && (mine.player1Id === myId || mine.player2Id === myId) ? mine : null;
  const hand = useMyHand(leagueId, myNext?.id ?? null);
  const lock = useLockHero(leagueId);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!boot.data) return null;
  const heroes = boot.data.heroes;
  const roles = boot.data.roles;
  const heroOf = (id: number) => heroes.find((h) => h.id === id);
  const banned = bans.data ?? [];

  const choose = async (heroId: number) => {
    if (!myNext) return;
    setBusy(heroId);
    setError(null);
    setError(await lock(myNext.id, heroId));
    setBusy(null);
  };

  return (
    <View style={styles.root}>
      {myNext && hand.data && (
        <View style={styles.section}>
          <Text variant="label" muted>
            {`Your hand · ${seriesLabel(t, myNext)}${myNext.role ? ` · ${myNext.role}` : ''}`}
          </Text>
          <View style={styles.card}>
            <View style={styles.hand}>
              {hand.data.heroIds.map((id) => {
                const hero = heroOf(id);
                if (!hero) return null;
                const role = roles.find((r) => r.name === hero.primaryRole);
                const locked = hand.data!.lockedHeroId === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityLabel={`${hero.name}${locked ? ', locked' : ''}`}
                    accessibilityState={{ checked: locked, busy: busy === id }}
                    onPress={() => choose(id)}
                    style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
                    <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, role?.color)} icon={role?.icon} size={84}
                      selected={locked} portraitId={hero.hasPortrait ? hero.id : null} />
                    <Text variant="small" numberOfLines={1} muted={!locked}>
                      {hero.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.lockLine}>
              <Lock size={14} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text variant="small" muted style={styles.flex}>
                {hand.data.lockedHeroId
                  ? hand.data.opponentLocked
                    ? 'Both locked: Face-off reveals them.'
                    : 'Locked. Hidden until Face-off.'
                  : 'Tap one to lock it. Only you see this.'}
              </Text>
            </View>
          </View>
          {error && <Text color={colors.danger}>{error}</Text>}
        </View>
      )}

      {banned.length > 0 && (
        <View style={styles.section}>
          <Text variant="label" muted>
            Bans
          </Text>
          <BannedHeroes heroIds={banned} heroes={heroes} roles={roles} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  section: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md },
  hand: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  pick: { alignItems: 'center', gap: space.xs, flex: 1, borderRadius: radius.surface, paddingVertical: space.xs },
  pressed: { backgroundColor: colors.surfaceRaised },
  lockLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
});
