import { CloudOff } from 'lucide-react-native';
import { FlatList, StyleSheet, View } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { usePendingSaves } from '@/src/games/mlbb/saves';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** MLBB History. Search, season picker, edit and delete are milestone 8. */
export function HistoryScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const pending = usePendingSaves(leagueId);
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
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title">History</Text>
          {pending.length > 0 && (
            <View style={styles.offline}>
              <CloudOff size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text variant="label" muted>
                {pending.some((p) => p.error) ? 'A match could not be saved.' : 'Offline: matches will sync.'}
              </Text>
            </View>
          )}
          {pending.map((p) => {
            const p1Won = p.body.winnerId === p.body.player1Id;
            return (
              <View key={p.key} style={styles.row}>
                <Text variant="small" muted style={styles.no}>
                  {p.error ? 'Not saved' : 'Waiting'}
                </Text>
                <Text style={styles.flex} numeric>
                  <Text color={p1Won ? colors.winner : undefined}>{nameOf(p.body.player1Id)}{p1Won ? ' ♛' : ''}</Text>
                  {`  ${p.body.score1}–${p.body.score2}  `}
                  <Text color={!p1Won ? colors.winner : undefined}>{nameOf(p.body.player2Id)}{!p1Won ? ' ♛' : ''}</Text>
                </Text>
                <Text variant="small" muted>{p.error?.message ?? p.body.role}</Text>
              </View>
            );
          })}
        </View>
      }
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
  header: { marginBottom: space.md, gap: space.sm },
  offline: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  no: { width: 56 },
  flex: { flex: 1 },
});
