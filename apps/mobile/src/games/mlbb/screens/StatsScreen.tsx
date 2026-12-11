import { formatWinPct, standings, type StatsMatch } from '@arena/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { StateView } from '@/src/ui/StateView';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** MLBB Stats. A plain standings list for now; the full Stats screen is milestone 9. */
export function StatsScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league." />;
  const data = boot.data;
  const matches: StatsMatch[] = data.matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null }));
  const rows = standings(matches, data.core.members.filter((m) => m.active).map((m) => m.userId));
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';
  return (
    <ScrollView contentContainerStyle={styles.root}>
      <Text variant="title">Standings</Text>
      <View style={styles.list}>
        {rows.map((r, i) => (
          <View key={r.userId} style={[styles.row, i > 0 && styles.divider]}>
            <Text variant="subheading" numeric style={styles.rank} muted>{i + 1}</Text>
            <Text variant="subheading" style={styles.name}>{nameOf(r.userId)}{i === 0 && r.played > 0 ? ' ♛' : ''}</Text>
            <Text numeric>{r.wins}–{r.losses}</Text>
            <Text numeric muted style={styles.pct}>{formatWinPct(r.wins, r.played)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, gap: space.lg },
  list: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, minHeight: 52, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rank: { width: 20 },
  name: { flex: 1 },
  pct: { width: 56, textAlign: 'right' },
});
