import { useQueryClient } from '@tanstack/react-query';
import { RefreshCcw } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import type { ModuleSettingsProps } from '@/src/games/registry';
import { colors } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * MLBB's group on Settings (admin only, PLAN.md 8.6): the hero list from Moonton, with "sync now".
 * Roles are the game's own (Moonton's six); which ones a spin uses is chosen in the spin setup.
 */
export function MlbbSettings({ leagueId, isAdmin }: ModuleSettingsProps) {
  if (!isAdmin) return null;
  return (
    <>
      <HeroesGroup leagueId={leagueId} />
    </>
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
