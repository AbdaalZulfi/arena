import { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import { HeroInk } from '@/src/games/mlbb/HeroInk';

/**
 * A player's hero face printed in ink dots, filling a box of any shape: the big tournament card on
 * Events on tablets and desktops (PLAN.md 8, 8.7), both players of the match behind its title. Their face is
 * the one Stats and the profile use. Nothing for a guest (portraits need a sign-in) or a player with no face yet.
 */
export function PlayerInk({ leagueId, userId, width, height, ink, fadeSides = 0.16, style }: {
  leagueId: number;
  userId: number;
  width: number;
  height: number;
  ink: string;
  fadeSides?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const boot = useMlbbBootstrap(leagueId).data;
  const face = useMemo(() => (boot ? faceOf(boot, asStats(boot.matches), userId) : null), [boot, userId]);
  if (!face?.hasPortrait || width <= 0 || height <= 0) return null;
  return <HeroInk heroId={face.id} width={width} height={height} ink={ink} focusY={0.25} fadeFrom={0.5} fadeIn={0.04} fadeSides={fadeSides} press style={style} />;
}
