import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Field } from '@/src/ui/Field';
import { Group } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/**
 * Settings › Season (admin, PLAN.md 8.6): end the current season and start the next. Ended seasons
 * stay readable in History and Stats. Typing CLOSE guards against a stray tap.
 */
export function SeasonGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const league = useLeagueCore(leagueId);
  const current = league.data?.season ?? null;
  const next = `Season ${(league.data?.seasons.length ?? 0) + 1}`;
  const [name, setName] = useState<string>('');
  const [confirm, setConfirm] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const close = async () => {
    if (confirm.trim() !== 'CLOSE') return setError('Type CLOSE to confirm.');
    const newName = name.trim() || next;
    setBusy(true);
    setError(null);
    const { error: e, response } = await session.client.POST('/v1/leagues/{leagueId}/seasons/close', {
      params: { path: { leagueId } },
      body: { confirm: 'CLOSE', newName },
    });
    setBusy(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't close the season."));
    setName('');
    setConfirm('');
    await queryClient.invalidateQueries();
    toast.show({ message: `${current?.name ?? 'The season'} closed. ${newName} has started.` });
  };

  return (
    <Group title="Season">
      <View style={styles.body}>
        <Text>
          Current season: <Text style={styles.bold}>{current?.name ?? 'none'}</Text>
        </Text>
        <Field label="Next season's name" value={name} onChangeText={setName} placeholder={next} />
        <Field label="Type CLOSE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} placeholder="CLOSE" />
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title="Close season" kind="danger" onPress={close} busy={busy} />
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.lg, gap: space.md },
  bold: { fontFamily: fonts.bold },
});
