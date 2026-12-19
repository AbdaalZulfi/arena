import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { gameModules } from '@/src/games/registry';

/**
 * What's on right now, on every tab (owner 2026-12-19: over the app, not on the Play tab). The league's
 * game module draws it. Phones: a line under the header (`floating` off), part of the page so it covers
 * nothing. Tablets and desktops: its cards float in the bottom right corner over the page.
 */
export function LiveNow({ floating }: { floating: boolean }) {
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const Bar = current ? gameModules[current.gameId]?.LiveBar : undefined;
  if (!current || !Bar) return null;
  if (!floating) return <Bar leagueId={current.id} floating={false} />;
  return (
    <View pointerEvents="box-none" style={[styles.corner, { bottom: insets.bottom + 20, right: insets.right + 24 }]}>
      <Bar leagueId={current.id} floating />
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', width: 320, maxWidth: '90%', boxShadow: '0 12px 32px rgba(0,0,0,0.45)' } as object,
});
