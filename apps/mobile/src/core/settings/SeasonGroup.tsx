import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

const DAY = 86_400_000;
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/**
 * Settings › Season (admin, PLAN.md 3.6, 8.6), the last admin group: when the season ends. It closes
 * by itself then and the next one starts; nobody closes one by hand (user decision 2026-12-16). The
 * date follows Mobile Legends' seasons (two of ours to one of theirs), so the admin can move it once
 * the real one is announced.
 */
export function SeasonGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const league = useLeagueCore(leagueId);
  const current = league.data?.season ?? null;
  const saved = current?.endsAt ?? null;
  // The date being picked; until it's touched, the saved one.
  const [picked, setPicked] = useState<number | null>(null);
  const date = picked ?? (saved ? Date.parse(saved) : null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (date === null) return;
    setBusy(true);
    setError(null);
    const { error: e, response } = await session.client.PUT('/v1/leagues/{leagueId}/seasons/current/end', {
      params: { path: { leagueId } },
      body: { endsAt: new Date(date).toISOString() },
    });
    setBusy(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't change the date."));
    await queryClient.invalidateQueries();
    setPicked(null);
    toast.show({ message: `${current?.name ?? 'The season'} ends ${dayFormat.format(date)}.` });
  };

  if (!current) return <Text muted>No season yet.</Text>;
  // Past its end but still going: a live tournament is holding it open, and it closes with that.
  if (saved && Date.parse(saved) <= Date.now()) {
    return <Text style={styles.center}>{current.name} ends when the tournament has its champion.</Text>;
  }
  const from = date ?? Date.now() + 45 * DAY;
  return (
    <View style={styles.root}>
      <Text muted style={styles.center}>
        {current.name} ends and the next one starts
      </Text>
      <View style={styles.stepper}>
        <IconButton icon={Minus} label="A day earlier" onPress={() => setPicked(from - DAY)} disabled={from - DAY < Date.now() + DAY} />
        <View style={styles.date} accessible accessibilityLiveRegion="polite">
          <Text variant="heading">{date ? dayFormat.format(date) : 'Not set'}</Text>
          {date !== null && (
            <Text variant="small" muted>
              {timeFormat.format(date)}
            </Text>
          )}
        </View>
        <IconButton icon={Plus} label="A day later" onPress={() => setPicked(from + DAY)} />
      </View>
      <Text variant="small" muted style={styles.center}>
        An estimate until Moonton announces it.
      </Text>
      {error && <Text color={colors.danger}>{error}</Text>}
      <Button title="Save" onPress={save} busy={busy} disabled={picked === null || (saved !== null && picked === Date.parse(saved))} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  center: { textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm },
  date: { alignItems: 'center' },
});
