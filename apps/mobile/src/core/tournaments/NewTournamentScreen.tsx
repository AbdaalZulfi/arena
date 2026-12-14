import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChartNoAxesColumnIncreasing, Check, ChevronLeft, ChevronRight, Repeat, Shuffle, type LucideIcon } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi } from '@/src/core/session/SessionProvider';
import { when } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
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

const FORMATS: { label: string; value: string | null; icon: LucideIcon; help: string }[] = [
  { label: 'Surprise', value: null, icon: Shuffle, help: 'Arena picks the format too.' },
  { label: 'Round robin', value: 'round_robin', icon: Repeat, help: 'Everyone plays everyone; most wins takes it.' },
  { label: 'The Climb', value: 'climb', icon: ChartNoAxesColumnIncreasing, help: 'Seeds first, then climb the ladder to seed 1.' },
];

const CHOICES: Choice[] = [
  { label: 'In an hour', at: () => new Date(Date.now() + 60 * 60 * 1000) },
  { label: 'Tonight, 22:00', at: () => nextAt(22) },
  { label: 'Tomorrow, 20:00', at: () => nextAt(20, 1) },
  { label: 'In 3 days', at: () => nextAt(20, 3) },
  { label: 'In a week', at: () => nextAt(20, 7) },
];

/**
 * Announce a tournament (admin, PLAN.md 8.7), as a page: the format, when entries close and the
 * module's extras (MLBB: bans). The title is drawn by the server and shown once it's announced.
 */
export function NewTournamentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { current } = useLeague();
  const closeSheet = useRef<BottomSheetModal>(null);
  const [choice, setChoice] = useState<number>(2);
  const [format, setFormat] = useState<string | null>(null);
  const [setup, setSetup] = useState<number[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const moduleSetup = current ? gameModules[current.gameId]?.tournamentSetup : undefined;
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
    if (!response.ok || !data) {
      setBusy(false);
      return setError(apiMessage(e, "Couldn't announce the tournament."));
    }
    if (moduleSetup && setup.length > 0) {
      const failed = await moduleSetup.save(api, current.id, data.id, setup);
      if (failed) toast.show({ message: `Announced, but the bans didn't save: ${failed}` });
    }
    setBusy(false);
    await queryClient.invalidateQueries({ queryKey: ['tournaments', current.id] });
    toast.show({ message: `You're playing for ${data.title}.` });
    router.replace(`/tournaments/${data.id}`);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text variant="title">New tournament</Text>
          <Text muted>Arena draws the title when you announce.</Text>
        </View>

        <View style={styles.section}>
          <Text variant="label" muted>
            Format
          </Text>
          <View style={styles.tiles} accessibilityRole="radiogroup">
            {FORMATS.map((f) => {
              const on = format === f.value;
              const Icon = f.icon;
              return (
                <Pressable
                  key={f.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${f.label}. ${f.help}`}
                  onPress={() => setFormat(f.value)}
                  style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && styles.pressed]}>
                  <Icon size={iconSize.lg} strokeWidth={iconStroke} color={on ? colors.text : colors.textMuted} />
                  <Text variant="label" color={on ? colors.text : colors.textMuted} numberOfLines={1}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="small" muted numberOfLines={1}>
            {FORMATS.find((f) => f.value === format)!.help}
          </Text>
        </View>

        <Group>
          <Row onPress={() => closeSheet.current?.present()} label={`Entries close ${CHOICES[choice]!.label}, change`}>
            <Text style={styles.flex}>Entries close</Text>
            <Text muted>{when(joinBy.toISOString())}</Text>
            <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          </Row>
        </Group>

        {moduleSetup && current && <moduleSetup.Picker leagueId={current.id} value={setup} onChange={setSetup} />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
      </View>

      <Sheet ref={closeSheet} title="Entries close">
        <Group inSheet>
          {CHOICES.map((c, i) => (
            <Row
              key={c.label}
              divider={i > 0}
              label={c.label}
              onPress={() => {
                setChoice(i);
                closeSheet.current?.dismiss();
              }}>
              <Text style={styles.flex}>{c.label}</Text>
              {choice === i && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Row>
          ))}
        </Group>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section, paddingBottom: space.section },
  footer: { paddingHorizontal: space.edge, paddingTop: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  head: { gap: space.xs },
  section: { gap: space.sm },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.lg,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileOn: { borderColor: colors.text, backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
});
