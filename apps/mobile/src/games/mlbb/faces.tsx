import { faceHero, type StatsMatch } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, RotateCcw } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type Hero = MlbbBootstrap['heroes'][number];

/** The hero a player picked as their face (user decision 2026-12-12), or null for automatic. */
export function chosenHero(boot: MlbbBootstrap, userId: number): Hero | null {
  const heroId = boot.avatars.find((a) => a.userId === userId)?.heroId;
  return heroId ? (boot.heroes.find((h) => h.id === heroId) ?? null) : null;
}

/**
 * A player's face everywhere (PLAN.md 8.4): the hero they picked, else the hero they've won with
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

const asStats = (boot: MlbbBootstrap): StatsMatch[] =>
  boot.matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null }));

/** A player's avatar on core screens (the profile card): their face this season. */
export function ProfileAvatar({ leagueId, userId, name, size }: { leagueId: number; userId: number; name: string; size: number }) {
  const boot = useMlbbBootstrap(leagueId);
  const hero = useMemo(() => (boot.data ? faceOf(boot.data, asStats(boot.data), userId) : null), [boot.data, userId]);
  return <PlayerFace name={name} hero={hero} roles={boot.data?.roles ?? []} size={size} />;
}

/**
 * "Your face" in the profile sheet: shows the hero in use and opens the hero picker (every hero)
 * to choose another; a reset icon goes back to automatic. Saved on the server, so it shows the
 * same on every phone and in Stats for everyone.
 */
export function ProfileFacePicker({ leagueId }: { leagueId: number }) {
  const { me, session } = useSession();
  const boot = useMlbbBootstrap(leagueId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const picker = useRef<BottomSheetModal>(null);
  const [busy, setBusy] = useState<boolean>(false);
  if (!me || !boot.data) return null;
  const data = boot.data;
  const chosen = chosenHero(data, me.id);
  const automatic = faceOf({ ...data, avatars: [] }, asStats(data), me.id);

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

  return (
    <>
      {/* The reset sits beside the row, not inside it: no button inside a button. */}
      <View style={styles.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Your hero face, ${chosen ? chosen.name : 'automatic'}. Change it`}
          disabled={busy}
          onPress={() => picker.current?.present()}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.flex}>Hero face</Text>
          <Text muted numberOfLines={1} style={styles.value}>
            {chosen ? chosen.name : automatic ? `Auto (${automatic.name})` : 'Auto'}
          </Text>
          {!chosen && <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />}
        </Pressable>
        {chosen && (
          <View style={styles.reset}>
            <IconButton icon={RotateCcw} label="Back to automatic" color={colors.textMuted} onPress={() => void save(null)} />
          </View>
        )}
      </View>
      <HeroPickerSheet
        ref={picker}
        heroes={data.heroes}
        roles={data.roles}
        roundRole={null}
        playerName={me.name}
        title="Your hero face"
        selectedId={chosen?.id ?? null}
        onPick={(hero) => void save(hero.id)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  pressed: { backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
  value: { maxWidth: '55%' },
  reset: { marginLeft: -space.md, marginRight: space.xs },
});
