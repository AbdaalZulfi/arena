import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { Group } from '@/src/ui/List';
import { OrderedList, type OrderedItem } from '@/src/ui/OrderedList';
import { useToast } from '@/src/ui/Toast';

interface Member extends OrderedItem {
  userId: number | null;
}

/**
 * Settings › Players (admin, PLAN.md 8.6): who plays in this league, in order. The order also sets
 * each player's chart colour (PLAN.md 9.3). A new name creates that person; removing keeps their
 * old matches. Giving someone a login is in Users.
 */
export function PlayersGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const league = useLeagueCore(leagueId);
  const saved = useMemo<Member[]>(() => {
    const members = [...(league.data?.members ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || a.sortOrder - b.sortOrder);
    return members.map((m) => ({ key: `u${m.userId}`, userId: m.userId, name: m.name, active: m.active }));
  }, [league.data]);
  const [items, setItems] = useState<Member[]>(saved);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setItems(saved), [saved]);

  const dirty = JSON.stringify(items.map((i) => [i.key, i.name, i.active])) !== JSON.stringify(saved.map((i) => [i.key, i.name, i.active]));

  const save = async () => {
    setSaving(true);
    setError(null);
    const body = items.map((m, i) => ({ userId: m.userId, name: m.name, active: m.active, sortOrder: i }));
    const { error: e, response } = await session.client.PUT('/v1/leagues/{leagueId}/members', { params: { path: { leagueId } }, body });
    setSaving(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't save the players."));
    await queryClient.invalidateQueries();
    toast.show({ message: 'Players saved.' });
  };

  return (
    <Group title="Players" help="Removing someone keeps their old matches. The order sets each player's chart colour.">
      <OrderedList
        items={items}
        onChange={setItems}
        create={(name) => ({ key: `new-${name}-${Date.now()}`, userId: null, name, active: true })}
        addPlaceholder="Add a player"
        noun="player"
        dirty={dirty}
        saving={saving}
        onSave={save}
        error={error}
      />
    </Group>
  );
}
