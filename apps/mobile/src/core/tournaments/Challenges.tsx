import { StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { isOpen, useTournaments } from '@/src/core/tournaments/api';
import { OpenTournament } from '@/src/core/tournaments/TournamentCard';
import { space } from '@/src/theme/tokens';

/**
 * Challenges that are on (owner 2026-12-18): a best of 5 between two players, a title of each on the line, played
 * without cards, beside whatever tournament is open. Each has the tournament's own card and page (owner
 * 2027-01-02: "it should be the same as the tournament card"). Nothing when none is on.
 */
export function Challenges({ style }: { style?: object }) {
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const { me } = useSession();
  const list = useTournaments(leagueId);
  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const on = (list.data ?? []).filter((t) => t.format === 'challenge' && isOpen(t));
  if (leagueId === null || on.length === 0) return null;
  return (
    <View style={[styles.cards, style]}>
      {on.map((t) => (
        <OpenTournament key={t.id} tournament={t} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} canJoin={false}
          myId={me?.id ?? null} isAdmin={me?.role === 'ADMIN'} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: space.lg },
});
