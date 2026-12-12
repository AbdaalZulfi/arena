import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Field } from '@/src/ui/Field';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/** The games the server knows (GET /v1/games), for league rows and "new league". */
export function useGames() {
  const api = useApi();
  return useQuery({
    queryKey: ['games'],
    queryFn: async () => {
      const { data, error } = await api.GET('/v1/games');
      if (error || !data) throw new Error('Could not load games');
      return data;
    },
  });
}

/** Settings › Leagues (admin, PLAN.md 8.6): switch the league the app works on, or create one. */
export function LeaguesGroup() {
  const { session } = useSession();
  const { leagues, current, select } = useLeague();
  const games = useGames();
  const queryClient = useQueryClient();
  const toast = useToast();
  const sheet = useRef<BottomSheetModal>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const gameName = (id: string) => games.data?.find((g) => g.definition.id === id)?.definition.name ?? id;

  const create = async () => {
    const game = gameId ?? games.data?.[0]?.definition.id;
    if (!game) return setError('Choose a game.');
    if (!name.trim()) return setError('Enter a name for the league.');
    setBusy(true);
    setError(null);
    const { data, error: e, response } = await session.client.POST('/v1/leagues', { body: { gameId: game, name: name.trim() } });
    setBusy(false);
    if (!response.ok || !data) return setError(apiMessage(e, "Couldn't create the league."));
    await queryClient.invalidateQueries({ queryKey: ['leagues'] });
    select(data.id);
    setName('');
    sheet.current?.dismiss();
    toast.show({ message: `${data.name} created. The app now shows it.` });
  };

  return (
    <>
      <Group inSheet>
        {leagues.map((l, i) => (
          <Row key={l.id} divider={i > 0} onPress={() => select(l.id)} label={`${l.name}, ${gameName(l.gameId)}${l.id === current?.id ? ', current' : ''}`}>
            <View style={styles.flex}>
              <Text numberOfLines={1}>{l.name}</Text>
              <Text variant="small" muted>
                {gameName(l.gameId)}
              </Text>
            </View>
            {l.id === current?.id && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
          </Row>
        ))}
        <Row
          divider={leagues.length > 0}
          onPress={() => {
            setError(null);
            sheet.current?.present();
          }}
          label="Create a league">
          <Text style={styles.flex}>New league</Text>
          <Plus size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
        </Row>
      </Group>

      <Sheet ref={sheet} title="New league" stack="push">
        <Text variant="label" muted>
          Game
        </Text>
        <View style={styles.chips}>
          {(games.data ?? []).map((g) => (
            <Chip
              key={g.definition.id}
              label={g.definition.name}
              on={(gameId ?? games.data?.[0]?.definition.id) === g.definition.id}
              onPress={() => setGameId(g.definition.id)}
            />
          ))}
        </View>
        <Field inSheet label="Name" value={name} onChangeText={setName} placeholder="Friday nights" />
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title="Create league" onPress={create} busy={busy} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
