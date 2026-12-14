import { StyleSheet, View } from 'react-native';

import type { Tournament } from '@/src/core/tournaments/api';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { useBans } from '@/src/games/mlbb/tournaments/api';
import { BannedHeroes } from '@/src/games/mlbb/tournaments/BannedHeroes';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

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
    <View style={styles.root}>
      <Text variant="label" muted>
        Heroes
      </Text>
      <Text numberOfLines={1}>Pick 1 of your 3 each match. Hidden until both pick.</Text>
      {banned.length > 0 && <BannedHeroes heroIds={banned} heroes={boot.data.heroes} roles={boot.data.roles} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
