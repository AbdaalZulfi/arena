import { StyleSheet, View } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { StateView } from '@/src/ui/StateView';
import { seasonLine } from '@/src/games/mlbb/seasonLine';
import type { ModuleScreenProps } from '@/src/games/registry';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** MLBB Play. The wheel, Spin setup sheet and result arrive in milestone 6. */
export function PlayScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league. Pull to retry later." />;
  return (
    <View style={styles.root}>
      <Text variant="label" muted numeric>
        {seasonLine(boot.data)}
      </Text>
      <View style={styles.center}>
        <Text muted>The wheel arrives in milestone 6.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space.edge, paddingTop: space.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
