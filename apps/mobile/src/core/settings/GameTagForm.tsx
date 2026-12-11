import type { components } from '@arena/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Field } from '@/src/ui/Field';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type Game = components['schemas']['GameDto'];

/** Hints under each field, by key (shown when the game defines that field). */
const HINTS: Record<string, string> = {
  roleId: 'In the game: open your profile; it is the number under your name.',
  zoneId: 'The number in brackets right after your Role ID.',
};

/** A user's saved tag in one game (GET /v1/accounts/:gameId/:userId); null when none is saved. */
export function useGameAccount(gameId: string, userId: number | null) {
  const { session, me } = useSession();
  return useQuery({
    queryKey: ['account', gameId, userId],
    enabled: !!me && userId !== null,
    queryFn: async () => {
      const { data, response } = await session.client.GET('/v1/accounts/{gameId}/{userId}', {
        params: { path: { gameId, userId: userId! } },
      });
      if (response.status === 404) return null;
      if (!response.ok || !data) throw new Error('Could not load the game account');
      return data;
    },
  });
}

/** "Role ID 12345678 (2001)" style summary of a saved tag. */
export function tagSummary(game: Game, fields: Record<string, string> | undefined): string {
  if (!fields) return 'Not saved';
  return game.definition.accountFields.map((f) => `${f.label} ${fields[f.key] ?? '?'}`).join(', ');
}

interface Props {
  game: Game;
  userId: number;
  /** Whose tag it is, for the wording ("your" vs "Rauf's"). */
  ownerName: string | null;
  inSheet?: boolean;
  onDone?: () => void;
}

/**
 * The form for a player's game tag (PLAN.md 11 step 5): the game's own fields (MLBB: Role ID and
 * Zone ID) with where to find them, Save, and Remove. Used for "My game accounts" and by the admin
 * from a player's menu.
 */
export function GameTagForm({ game, userId, ownerName, inSheet, onDone }: Props) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const account = useGameAccount(game.definition.id, userId);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setValues(account.data?.fields ?? {});
  }, [account.data]);

  const whose = ownerName ? `${ownerName}'s` : 'Your';

  const save = async () => {
    setBusy(true);
    setError(null);
    const fields = Object.fromEntries(game.definition.accountFields.map((f) => [f.key, (values[f.key] ?? '').trim()]));
    const { error: e, response } = await session.client.PUT('/v1/accounts/{gameId}/{userId}', {
      params: { path: { gameId: game.definition.id, userId } },
      body: { fields },
    });
    setBusy(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't save the tag."));
    await queryClient.invalidateQueries({ queryKey: ['account', game.definition.id, userId] });
    toast.show({ message: `${whose} ${game.definition.shortName} tag is saved.` });
    onDone?.();
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    const { error: e, response } = await session.client.DELETE('/v1/accounts/{gameId}/{userId}', {
      params: { path: { gameId: game.definition.id, userId } },
    });
    setBusy(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't remove the tag."));
    setValues({});
    await queryClient.invalidateQueries({ queryKey: ['account', game.definition.id, userId] });
    toast.show({ message: `${whose} ${game.definition.shortName} tag is removed.` });
    onDone?.();
  };

  return (
    <View style={styles.root}>
      {game.definition.accountFields.map((f) => (
        <View key={f.key} style={styles.field}>
          <Field
            inSheet={inSheet}
            label={f.label}
            value={values[f.key] ?? ''}
            onChangeText={(v) => setValues((cur) => ({ ...cur, [f.key]: v.replace(/\D/g, '') }))}
            keyboardType="number-pad"
            autoCorrect={false}
            placeholder={f.key === 'zoneId' ? '2001' : '12345678'}
          />
          {HINTS[f.key] && (
            <Text variant="small" muted>
              {HINTS[f.key]}
            </Text>
          )}
        </View>
      ))}
      {error && <Text color={colors.danger}>{error}</Text>}
      <Button title="Save tag" onPress={save} busy={busy} />
      {account.data && <Button title="Remove tag" kind="quiet" onPress={remove} disabled={busy} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  field: { gap: space.xs },
});
