import { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import { useInk } from '@/src/games/mlbb/season/useSeason';
import { themeName } from '@/src/theme/tokens';
import { halftone } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';

/**
 * A player's hero face printed in ink on the page itself, fading in and out at its edges (the Hall of
 * Fame's King). Early in a season, before they have a hero in it, last season's. Takes no space when there's
 * nothing to print (no portrait, or a guest: portraits need a sign-in).
 */
export function FacePrint({ leagueId, userId, size, ink, style }: { leagueId: number; userId: number; size: number; ink: string; style?: StyleProp<ViewStyle> }) {
  const boot = useMlbbBootstrap(leagueId).data;
  const now = useMemo(() => (boot ? faceOf(boot, asStats(boot.matches), userId) : null), [boot, userId]);
  const last = boot?.core.seasons.find((s) => s.endedAt)?.id ?? null;
  const { matches } = useSeasonMatches(leagueId, now ? undefined : boot, last);
  const before = useMemo(() => (boot && !now && matches ? faceOf(boot, asStats(matches), userId) : null), [boot, now, matches, userId]);
  const face = now ?? before;
  const { grid, settled } = useInk(face?.hasPortrait ? face.id : null);
  // On the light page the ink makes the shadows, on the dark one the light.
  const shapes = useMemo(
    () => (grid ? halftone(grid, { x: 0, y: 0, size, ink, fadeFrom: 0.55, fadeIn: 0.12, fadeSides: 0.14, negative: themeName === 'light' }).still : null),
    [grid, size, ink],
  );
  if (!shapes && (settled || !face)) return null;
  return (
    <View style={[styles.root, { width: size, height: size }, style]} pointerEvents="none">
      {shapes && <Print key={face?.id} box={{ width: size, height: size }} shapes={shapes} press />}
    </View>
  );
}

const styles = StyleSheet.create({ root: { overflow: 'hidden' } });
