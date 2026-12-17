import { useQueryClient } from '@tanstack/react-query';
import { Image as ImageIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';
import { Toggle } from '@/src/ui/Toggle';
import { useToast } from '@/src/ui/Toast';

/**
 * Settings › Manage, admin (user decision 2026-12-17): how the match page shows the heroes, for the
 * whole league. On: the painting under a light screen of ink dots. Off: the painting alone.
 */
export function ArtStyleRow({ leagueId, divider }: { leagueId: number; divider?: boolean }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const boot = useMlbbBootstrap(leagueId).data;
  // Shown at once; the league's own value once it comes back.
  const [pending, setPending] = useState<boolean | null>(null);
  const ink = pending ?? (boot?.artStyle ?? 'ink') === 'ink';

  const set = async (on: boolean) => {
    setPending(on);
    const { error } = await session.client.PUT('/v1/mlbb/leagues/{leagueId}/settings/art-style', {
      params: { path: { leagueId } },
      body: { artStyle: on ? 'ink' : 'painting' },
    });
    if (error) toast.show({ message: apiMessage(error, "Couldn't change it.") });
    await queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
    setPending(null);
  };

  return (
    <Row divider={divider}>
      <View style={styles.inner}>
        <View style={styles.icon}>
          <ImageIcon size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text>Ink over the paintings</Text>
          <Text variant="small" muted numberOfLines={1}>
            Off shows the paintings alone.
          </Text>
        </View>
        <Toggle value={ink} disabled={!boot || pending !== null} onValueChange={(on) => void set(on)} accessibilityLabel="Ink over the paintings on the match page" />
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 32, height: 32, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
