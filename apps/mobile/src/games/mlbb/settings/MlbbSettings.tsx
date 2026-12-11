import { useQueryClient } from '@tanstack/react-query';
import { RefreshCcw } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import type { ModuleSettingsProps } from '@/src/games/registry';
import { colors, iconSize, iconStroke, roleLine } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { OrderedList, type OrderedItem } from '@/src/ui/OrderedList';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

interface RoleItem extends OrderedItem {
  id: number | null;
  color: string | null;
  icon: string | null;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * MLBB's groups on Settings (admin only, PLAN.md 8.6): the wheel's roles for this league, and the
 * hero list with "sync now". Plugged into the core Settings screen through the module registry.
 */
export function MlbbSettings({ leagueId, isAdmin }: ModuleSettingsProps) {
  if (!isAdmin) return null;
  return (
    <>
      <RolesGroup leagueId={leagueId} />
      <HeroesGroup leagueId={leagueId} />
    </>
  );
}

function RolesGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const boot = useMlbbBootstrap(leagueId);
  const saved = useMemo<RoleItem[]>(() => {
    const roles = [...(boot.data?.roles ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || a.sortOrder - b.sortOrder);
    return roles.map((r) => {
      const Icon = roleIcon(r.icon);
      return {
        key: `r${r.id}`,
        id: r.id,
        name: r.name,
        active: r.active,
        color: r.color ?? null,
        icon: r.icon ?? null,
        leading: <Icon size={iconSize.sm} strokeWidth={iconStroke} color={roleLine(roleFill(r.name, r.color))} />,
      };
    });
  }, [boot.data]);
  const [items, setItems] = useState<RoleItem[]>(saved);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setItems(saved), [saved]);

  const dirty = JSON.stringify(items.map((i) => [i.key, i.active])) !== JSON.stringify(saved.map((i) => [i.key, i.active]));

  const save = async () => {
    setSaving(true);
    setError(null);
    const body = items.map((r, i) => ({ id: r.id, name: r.name, active: r.active, sortOrder: i, color: r.color, icon: r.icon }));
    const { error: e, response } = await session.client.PUT('/v1/mlbb/leagues/{leagueId}/roles', { params: { path: { leagueId } }, body });
    setSaving(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't save the roles."));
    await queryClient.invalidateQueries({ queryKey: ['mlbb'] });
    toast.show({ message: 'Roles saved. The wheel uses them from the next spin.' });
  };

  const Fallback = roleIcon('circle-dot');
  return (
    <Group title="Roles" help="The wheel spins over the active roles, in this order.">
      <OrderedList
        items={items}
        onChange={setItems}
        create={(name) => ({
          key: `new-${name}-${Date.now()}`,
          id: null,
          name,
          active: true,
          color: null,
          icon: 'circle-dot',
          leading: <Fallback size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />,
        })}
        addPlaceholder="Add a role"
        noun="role"
        dirty={dirty}
        saving={saving}
        onSave={save}
        error={error}
      />
    </Group>
  );
}

function HeroesGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const boot = useMlbbBootstrap(leagueId);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const heroes = boot.data?.heroes ?? [];
  const portraits = heroes.filter((h) => h.hasPortrait).length;
  const syncedAt = boot.data?.core.game.charactersSyncedAt;

  const sync = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data, error: e, response } = await session.client.POST('/v1/mlbb/heroes/sync');
      if (!response.ok || !data) return setError(apiMessage(e, "Couldn't sync the heroes."));
      await queryClient.invalidateQueries({ queryKey: ['mlbb'] });
      const parts = [data.added ? `${data.added} new` : null, data.portraits ? `${data.portraits} new portraits` : null].filter(Boolean);
      toast.show({ message: parts.length ? `Heroes synced: ${parts.join(', ')}.` : 'Heroes are up to date.' });
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Group title="Mobile Legends">
      <Row>
        <View style={styles.flex}>
          <Text>Heroes</Text>
          <Text variant="small" muted>
            {busy
              ? 'Syncing with Moonton. New portraits can take a minute.'
              : `${heroes.length} heroes, ${portraits} with portraits.${syncedAt ? ` Synced ${dateFormat.format(new Date(syncedAt))}.` : ' Not synced yet.'}`}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={colors.textMuted} /> : <IconButton icon={RefreshCcw} label="Sync heroes now" onPress={sync} />}
      </Row>
      {error && (
        <Row divider>
          <Text color={colors.danger}>{error}</Text>
        </Row>
      )}
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
