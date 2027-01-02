import { Ban, ChessKnight, Hand } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Tournament } from '@/src/core/tournaments/api';
import { HowRow } from '@/src/core/tournaments/HowItWorks';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { useBans } from '@/src/games/mlbb/tournaments/api';
import { BannedHeroes } from '@/src/games/mlbb/tournaments/BannedHeroes';
import { space } from '@/src/theme/tokens';

/** The Climb: how many heroes you pick from on each step, from the ground up (HAND_BY_STEP in TournamentHeroes on the server). */
const HEROES_ON = [4, 3, 2, 1, 1];
export const stepNote = (step: number): string => `${HEROES_ON[step] ?? 1} ${HEROES_ON[step] === 1 || HEROES_ON[step] === undefined ? 'hero' : 'heroes'}`;

/**
 * The MLBB part of a tournament page: how heroes work (user decision 2026-12-14: Arena deals one per
 * player per match, revealed in Face-off, nobody picks) and the banned heroes.
 */
export function TournamentPanel({ leagueId, tournament: t }: { leagueId: number; tournament: Tournament; myId: number | null }) {
  const boot = useMlbbBootstrap(leagueId);
  const bans = useBans(leagueId, t.id);
  if (!boot.data) return null;
  const banned = bans.data ?? [];
  return (
    <>
      <HowRow icon={Hand} name="Heroes" says={t.format === 'climb'
        ? "Every game has its own role and new heroes for you. The higher you are, the fewer you get: 4 on the ground, then 3, 2, 1 and 1. Nobody sees your pick until you've both picked."
        : "Every game has its own role and 3 new heroes for you. Pick one. Nobody sees it until you've both picked."} />
      {t.format === 'round_robin' && (t.championUserId == null || t.series.some((s) => s.stage === 'joust')) && (
        <HowRow icon={ChessKnight} name="Take the horse" says="Win a game with a Charge on it and the loser's hero is yours too, as an extra choice. For your next game only." />
      )}
      {banned.length > 0 && (
        <HowRow icon={Ban} name="Banned" says="Nobody gets these heroes.">
          <View style={styles.banned}><BannedHeroes heroIds={banned} heroes={boot.data.heroes} roles={boot.data.roles} /></View>
        </HowRow>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  banned: { marginTop: space.md },
});
