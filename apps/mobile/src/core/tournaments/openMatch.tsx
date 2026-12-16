import { useRouter } from 'expo-router';
import { useCallback, type ComponentType } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { useStage } from '@/src/core/shell/Stage';

/** A match to open: its players, role and, for a tournament match, its series. */
export interface MatchParams {
  leagueId: number;
  role: string;
  left: number;
  right: number;
  series?: number;
}

/** A game module's way into a match, played over the app. `onCovered`: the screen under it is hidden. */
export interface MatchRevealProps {
  match: MatchParams;
  onCovered: () => void;
  onDone: () => void;
}

/**
 * Opens the match screen (user decision 2026-12-16: the reveal starts where you are, the page changes
 * under it, and it clears on the match). Without a reveal, or with reduced motion, it just opens.
 */
export function useOpenMatch(Reveal: ComponentType<MatchRevealProps> | undefined) {
  const router = useRouter();
  const stage = useStage();
  const reduce = useReducedMotion();
  return useCallback(
    (match: MatchParams, ready: boolean) => {
      const go = () =>
        router.push({
          pathname: '/face-off',
          params: {
            leagueId: String(match.leagueId),
            role: match.role,
            left: String(match.left),
            right: String(match.right),
            ...(match.series !== undefined ? { series: String(match.series) } : {}),
          },
        });
      if (!Reveal || !ready || reduce) go();
      else stage.show(<Reveal match={match} onCovered={go} onDone={stage.clear} />);
    },
    [Reveal, router, stage, reduce],
  );
}
