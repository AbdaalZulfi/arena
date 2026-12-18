import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { kv } from '@/src/core/storage/kv';
import { useTournaments } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';

/** A season that ended longer ago than this isn't news any more. */
const FRESH_DAYS = 30;
/** Nor a tournament (one starts a day after the last). */
const FRESH_TOURNAMENT_DAYS = 3;
/** Only from a tab: never over a match being played or a tournament being watched. */
const TABS = new Set(['/', '/events', '/stats', '/history', '/settings']);

const key = (seasonId: number, userId: number) => `arena.recap.${seasonId}.${userId}`;
const tournamentKey = (tournamentId: number, userId: number) => `arena.recap.t.${tournamentId}.${userId}`;

/**
 * A season ended: the next time its players have the app open on a tab, their recap opens, once per
 * device (user decision 2026-12-16). It stays in the profile after that. A tournament ended: the same for
 * its players (phase 6); it stays on the tournament's page.
 */
export function useRecapOnce(): void {
  const router = useRouter();
  const path = usePathname();
  const { me } = useSession();
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const hasRecap = !!current && !!gameModules[current.gameId]?.SeasonRecap;
  const last = (core.data?.seasons ?? [])
    .filter((s) => s.endedAt)
    .sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!))[0];
  const member = !!me && !!core.data?.members.some((m) => m.userId === me.id);
  const hasTournamentRecap = !!current && !!gameModules[current.gameId]?.TournamentRecap;
  const tournaments = useTournaments(hasTournamentRecap ? current.id : null);
  // The latest finished one you played (a Challenge between two others after it doesn't hide it).
  const lastTournament = (tournaments.data ?? []).find((t) => t.status === 'finished' && !!t.endedAt && !!me && t.entries.some((e) => e.userId === me.id));

  useEffect(() => {
    if (!me || !member || me.mustChangePassword || !TABS.has(path)) return;
    if (hasRecap && last && Date.now() - Date.parse(last.endedAt!) <= FRESH_DAYS * 86_400_000 && !kv.getString(key(last.id, me.id))) {
      kv.set(key(last.id, me.id), '1');
      router.push({ pathname: '/recap/[seasonId]', params: { seasonId: String(last.id) } });
      return;
    }
    const t = lastTournament;
    if (!t || Date.now() - Date.parse(t.endedAt!) > FRESH_TOURNAMENT_DAYS * 86_400_000) return;
    if (kv.getString(tournamentKey(t.id, me.id))) return;
    kv.set(tournamentKey(t.id, me.id), '1');
    router.push({ pathname: '/recap/tournament/[tournamentId]', params: { tournamentId: String(t.id) } });
  }, [hasRecap, last, lastTournament, me, member, path, router]);
}
