import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft, Dices } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi } from '@/src/core/session/SessionProvider';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/**
 * Announce a tournament (admin, PLAN.md 8.7). Always a surprise (user decision 2026-12-17): Arena draws
 * the title and the format (never the one just played), and there is no closing time: players join until
 * the admin starts it. The module's extras stay (MLBB: bans). Arena also announces the next one by
 * itself a day after one ends, so this is mostly for the first one or after a cancel.
 */
export function NewTournamentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { current } = useLeague();
  const [setup, setSetup] = useState<number[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const moduleSetup = current ? gameModules[current.gameId]?.tournamentSetup : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));
  const { wide, pageWidth, gutter } = useLayout();

  const announce = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    const { data, error: e, response } = await api.POST('/v1/leagues/{leagueId}/tournaments', { params: { path: { leagueId: current.id } } });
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

  const surprise = (
    <View style={styles.surprise}>
      <Dices size={wide ? 96 : 72} strokeWidth={1} color={colors.textMuted} />
      <Text fixed style={[styles.surpriseName, wide && styles.surpriseNameWide]}>Always a surprise</Text>
      <Text muted style={styles.center}>Arena draws the title and the format.</Text>
    </View>
  );
  const bans = moduleSetup && current && <moduleSetup.Picker leagueId={current.id} value={setup} onChange={setSetup} />;

  if (wide) {
    // As wide as a tab's page would be, centred: this is a stack page, outside the side panel.
    const pageW = Math.min(pageWidth - gutter * 2, 760);
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48 }}>
          <View style={[styles.page, { width: pageW }]}>
            <View style={styles.topWide}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
              <Text variant="title" accessibilityRole="header">New tournament</Text>
            </View>
            {surprise}
            {bans}
            <View style={styles.footWide}>
              {error && <Text color={colors.danger} style={styles.flex}>{error}</Text>}
              <View style={styles.announce}>
                <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <Text variant="title" accessibilityRole="header">New tournament</Text>
        {surprise}
        {bans}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section, paddingBottom: space.section },
  footer: { paddingHorizontal: space.edge, paddingTop: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  surprise: { alignItems: 'center', gap: space.sm, paddingVertical: space.section },
  surpriseName: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: 0.4, color: colors.text, textAlign: 'center' },
  surpriseNameWide: { fontSize: 56, lineHeight: 58 },
  page: { alignSelf: 'center', gap: 32 },
  topWide: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -10 },
  footWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.lg, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.border },
  announce: { width: 280 },
});
