import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { kv } from '@/src/core/storage/kv';
import { gameModules } from '@/src/games/registry';

/** A season that ended longer ago than this isn't news any more. */
const FRESH_DAYS = 30;
/** Only from a tab: never over a match being played or a tournament being watched. */
const TABS = new Set(['/', '/events', '/stats', '/history', '/settings']);

const key = (seasonId: number, userId: number) => `arena.recap.${seasonId}.${userId}`;

/**
 * A season ended: the next time its players have the app open on a tab, their recap opens, once per
 * device (user decision 2026-12-16). It stays in the profile after that.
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

  useEffect(() => {
    if (!hasRecap || !last || !me || !member || me.mustChangePassword || !TABS.has(path)) return;
    if (Date.now() - Date.parse(last.endedAt!) > FRESH_DAYS * 86_400_000) return;
    if (kv.getString(key(last.id, me.id))) return;
    kv.set(key(last.id, me.id), '1');
    router.push({ pathname: '/recap/[seasonId]', params: { seasonId: String(last.id) } });
  }, [hasRecap, last, me, member, path, router]);
}
