import { FlatList, StyleSheet, View } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { StateView } from '@/src/ui/StateView';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** MLBB History. A plain list for now; search, edit and delete are milestone 8. */
export function HistoryScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league." />;
  const data = boot.data;
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';
  const items = [...data.matches].reverse();
  return (
    <FlatList
      data={items}
      keyExtractor={(m) => String(m.id)}
      contentContainerStyle={styles.root}
      ListHeaderComponent={<Text variant="title" style={styles.title}>History</Text>}
      renderItem={({ item: m }) => {
        const p1Won = m.winnerId === m.player1Id;
        return (
          <View style={styles.row}>
            <Text numeric muted style={styles.no}>#{m.matchNo}</Text>
            <Text style={styles.flex} numeric>
              <Text color={p1Won ? colors.winner : undefined}>{nameOf(m.player1Id)}{p1Won ? ' ♛' : ''}</Text>
              {`  ${m.score1}–${m.score2}  `}
              <Text color={!p1Won ? colors.winner : undefined}>{nameOf(m.player2Id)}{!p1Won ? ' ♛' : ''}</Text>
            </Text>
            <Text variant="small" muted>{m.role ?? ''}</Text>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: space.edge, paddingBottom: space.section },
  title: { marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  no: { width: 36 },
  flex: { flex: 1 },
});
