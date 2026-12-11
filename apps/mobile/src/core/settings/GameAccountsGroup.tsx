import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { GameTagForm, tagSummary, useGameAccount } from '@/src/core/settings/GameTagForm';
import { useGames } from '@/src/core/settings/LeaguesGroup';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/**
 * Settings › My game accounts (PLAN.md 8.6): your tag in the current league's game, so match data
 * can be matched to you later. Any signed-in player; the tag is private to you and the admin.
 */
export function GameAccountsGroup() {
  const { me } = useSession();
  const { current } = useLeague();
  const games = useGames();
  const sheet = useRef<BottomSheetModal>(null);
  const game = games.data?.find((g) => g.definition.id === current?.gameId);
  const account = useGameAccount(current?.gameId ?? '', me?.id ?? null);
  if (!me || !game || game.definition.accountFields.length === 0) return null;

  return (
    <>
      <Group title="My game accounts" help="Only you and the admin can see your tag.">
        <Row onPress={() => sheet.current?.present()} label={`${game.definition.name} tag`}>
          <View style={styles.flex}>
            <Text>{game.definition.name}</Text>
            <Text variant="small" muted numberOfLines={1}>
              {account.isPending ? ' ' : account.data ? tagSummary(game, account.data.fields) : 'Add your tag'}
            </Text>
          </View>
        </Row>
      </Group>
      <Sheet ref={sheet} title={`Your ${game.definition.shortName} tag`}>
        <GameTagForm game={game} userId={me.id} ownerName={null} inSheet onDone={() => sheet.current?.dismiss()} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
