import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import type { FaceOffProps } from '@/src/games/registry';
import { space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** MLBB Face-off. The plates, hero picker and save arrive in milestone 7. */
export function FaceOffScreen({ leagueId, params }: FaceOffProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const boot = useMlbbBootstrap(leagueId);
  if (!boot.data) return <StateView loading />;
  const name = (id: string | undefined) => boot.data.core.members.find((m) => String(m.userId) === id)?.name ?? '?';
  const next = Math.max(0, ...boot.data.matches.map((m) => m.matchNo)) + 1;
  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
      <Text variant="title">Match {next} · {params.role} round</Text>
      <Text variant="heading">{name(params.left)} vs {name(params.right)}</Text>
      <Text muted>Hero picker, kills and Save match arrive in milestone 7.</Text>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: space.edge, gap: space.md } });
