import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi } from '@/src/core/session/SessionProvider';
import { when } from '@/src/core/tournaments/api';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

interface Choice {
  label: string;
  at: () => Date;
}

/** Today at hh:00, or tomorrow when that has passed. */
function nextAt(hour: number, daysAhead = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  if (daysAhead === 0 && d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d;
}

const FORMATS: { label: string; value: string | null; help: string }[] = [
  { label: 'Surprise me', value: null, help: 'Arena picks the format too, and reveals it with the title.' },
  { label: 'Round robin', value: 'round_robin', help: 'Everyone plays everyone, a role per round. Most wins takes the title.' },
  { label: 'The Climb', value: 'climb', help: 'Everyone plays everyone for seeds, then the lowest seed climbs the ladder to seed 1.' },
];

const CHOICES: Choice[] = [
  { label: 'In an hour', at: () => new Date(Date.now() + 60 * 60 * 1000) },
  { label: 'Tonight, 22:00', at: () => nextAt(22) },
  { label: 'Tomorrow, 20:00', at: () => nextAt(20, 1) },
  { label: 'In 3 days', at: () => nextAt(20, 3) },
  { label: 'In a week', at: () => nextAt(20, 7) },
];

/**
 * Announce a tournament (admin, PLAN.md 8.7), as a page. The admin only says when entries close: the
 * title is drawn by the server and shown once it's announced.
 */
export function NewTournamentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { current } = useLeague();
  const [choice, setChoice] = useState<number>(2);
  const [format, setFormat] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const joinBy = useMemo<Date>(() => CHOICES[choice]!.at(), [choice]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));

  const announce = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    const { data, error: e, response } = await api.POST('/v1/leagues/{leagueId}/tournaments', {
      params: { path: { leagueId: current.id } },
      body: { joinBy: CHOICES[choice]!.at().toISOString(), format },
    });
    setBusy(false);
    if (!response.ok || !data) return setError(apiMessage(e, "Couldn't announce the tournament."));
    await queryClient.invalidateQueries({ queryKey: ['tournaments', current.id] });
    toast.show({ message: `Announced. You're playing for ${data.title}.` });
    router.replace(`/tournaments/${data.id}`);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.section }]}>
        <View style={styles.head}>
          <Text variant="title">New tournament</Text>
          <Text muted>
            Arena draws the title you all play for when you announce it. Sometimes a title comes back, and whoever holds it has to defend it.
          </Text>
        </View>

        <View style={styles.section}>
          <Text variant="label" muted>
            Format
          </Text>
          <View style={styles.chips}>
            {FORMATS.map((f) => (
              <Chip key={f.label} label={f.label} on={format === f.value} onPress={() => setFormat(f.value)} />
            ))}
          </View>
          <Text variant="small" muted>
            {FORMATS.find((f) => f.value === format)!.help}
          </Text>
        </View>

        <View style={styles.section}>
          <Text variant="label" muted>
            Entries close
          </Text>
          <View style={styles.chips}>
            {CHOICES.map((c, i) => (
              <Chip key={c.label} label={c.label} on={choice === i} onPress={() => setChoice(i)} />
            ))}
          </View>
          <Text variant="small" muted>
            {`Players can join until ${when(joinBy.toISOString())}. You can start it earlier once two are in.`}
          </Text>
        </View>

        <View style={styles.section}>
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section },
  head: { gap: space.sm },
  section: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
