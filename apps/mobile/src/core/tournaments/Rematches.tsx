import { useRouter } from 'expo-router';
import { Swords } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useCallRematch, useRematches } from '@/src/core/tournaments/api';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { useToast } from '@/src/ui/Toast';
import { Text } from '@/src/ui/Text';

/** The current league and a player's name in it. */
function usePeople() {
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const nameOf = (id: number) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  return { leagueId, nameOf };
}

/**
 * Your rematch for a title you lost to a Challenge (owner decision 2026-12-18): one, this season, best of
 * 3 against whoever holds it now. Nothing when you have none. titleId: only the rematch for that title.
 */
export function Rematches({ titleId, style }: { titleId?: number; style?: object }) {
  const router = useRouter();
  const toast = useToast();
  const { leagueId, nameOf } = usePeople();
  const rematches = useRematches(leagueId);
  const callRematch = useCallRematch(leagueId);
  const [busy, setBusy] = useState<number | null>(null);
  const list = (rematches.data?.rematches ?? []).filter((r) => titleId === undefined || r.titleId === titleId);
  if (list.length === 0) return null;
  const blocked = rematches.data?.reason ?? null;

  const call = async (id: number) => {
    setBusy(id);
    try {
      const t = await callRematch(id);
      router.push(`/tournaments/${t.id}`);
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.panels, style]}>
      {list.map((r) => (
        <View key={r.id} style={styles.panel}>
          <View style={styles.head}>
            <Swords size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
            <Text fixed style={styles.title} numberOfLines={2}>{`Win ${r.title} back`}</Text>
          </View>
          <Text muted>{blocked ?? 'One rematch this season, best of 3.'}</Text>
          <Button title={`Rematch ${nameOf(r.holderId)}`} onPress={() => void call(r.id)} busy={busy === r.id} disabled={!!blocked || busy !== null} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panels: { gap: space.md },
  panel: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.5 },
});
