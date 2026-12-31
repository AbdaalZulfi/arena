import { useIsFocused } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLaunched } from '@/src/core/shell/launched';
import { gameModules } from '@/src/games/registry';
import { space } from '@/src/theme/tokens';

/**
 * What's on right now, floating over every tab (owner 2026-12-19: over the app, not on the Play tab; the
 * same card on phones as on tablets, "on the top bar somewhere, like as a popover floating"). The
 * league's game module draws it, cards or the small button they shrink to. Phones: across the top, just
 * under the header (`top` is where the header ends). Tablets and desktops: the bottom right corner.
 *
 * The cards show for a few seconds only (owner 2026-12-31), so they are drawn only while they can be
 * seen: not under the launch animation, and not under a page opened over the tabs. Their seconds start
 * when they come into sight.
 */
export function LiveNow({ wide, top, hidden }: { wide: boolean; top: number; /** A stage has the whole screen for a moment. */ hidden?: boolean }) {
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const launched = useLaunched();
  const inSight = useIsFocused();
  const Bar = current ? gameModules[current.gameId]?.LiveBar : undefined;
  if (!current || !Bar || hidden || !launched || !inSight) return null;
  return (
    <View pointerEvents="box-none" style={[styles.float, wide ? [styles.corner, { bottom: insets.bottom + 20, right: insets.right + 24 }] : { top: top + space.sm, left: space.edge, right: space.edge }]}>
      <Bar leagueId={current.id} />
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute' },
  corner: { width: 320, maxWidth: '90%' },
});
