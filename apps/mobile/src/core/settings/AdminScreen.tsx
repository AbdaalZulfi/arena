import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft, Trophy, Users } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { warmDice } from '@/src/core/dice/host';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi } from '@/src/core/session/SessionProvider';
import { DiceTrial } from '@/src/core/settings/DiceTrial';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { NavRow } from '@/src/core/settings/NavRow';
import { PackTrial } from '@/src/core/settings/PackTrial';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { useAndroidRelease } from '@/src/core/shell/appRelease';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Group } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { SidePanel } from '@/src/ui/SidePanel';
import { Text } from '@/src/ui/Text';

/**
 * Settings, Admin (owner 2027-01-01: "anything admin related goes to the nested screen"): the players, the
 * leagues and the game's own rows; announcing a new Android app; and the places to try a pack and the dice,
 * which used to crowd Version. Players and Leagues open in a sheet on phones and from the side elsewhere.
 */
export function AdminScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { current, leagues } = useLeague();
  const { pageWidth, gutter, wide } = useLayout();
  const [panel, setPanel] = useState<'players' | 'leagues' | null>(null);
  const players = useRef<BottomSheetModal>(null);
  const leaguesSheet = useRef<BottomSheetModal>(null);
  const AdminRows = current ? gameModules[current.gameId]?.AdminRows : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  // Got ready while the page is open, so a test roll starts at once.
  useEffect(() => warmDice(), []);

  return (
    <View style={styles.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section, paddingHorizontal: gutter }}>
        <View style={[styles.page, { width: Math.min(pageWidth - gutter * 2, 640) }]}>
          <View>
            <View style={styles.top}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
            </View>
            <Text fixed style={styles.title} accessibilityRole="header">Admin</Text>
          </View>

          <Group small title="Manage">
            {current && (
              <NavRow icon={Users} title="Players" summary="Add, rename, give logins" onPress={() => (wide ? setPanel('players') : players.current?.present())} />
            )}
            <NavRow
              divider={!!current}
              icon={Trophy}
              title="Leagues"
              summary={leagues.length === 1 ? '1 league' : `${leagues.length} leagues`}
              onPress={() => (wide ? setPanel('leagues') : leaguesSheet.current?.present())}
            />
            {AdminRows && current && <AdminRows leagueId={current.id} divider />}
          </Group>

          <Section title="Announcements">
            <Announce />
          </Section>

          <Section title="Tests">
            <PackTrial />
            <DiceTrial />
          </Section>
        </View>
      </ScrollView>

      {current && (
        <Opened wide={wide} open={panel === 'players'} sheetRef={players} title="Players" onClose={() => setPanel(null)}>
          <PlayersGroup key={`p${current.id}`} leagueId={current.id} />
        </Opened>
      )}
      <Opened wide={wide} open={panel === 'leagues'} sheetRef={leaguesSheet} title="Leagues" onClose={() => setPanel(null)}>
        <LeaguesGroup />
      </Opened>
    </View>
  );
}

/**
 * A new APK the admin has installed but not announced: they tell everyone from here (PLAN.md 3.10). The
 * panel is always there and says why there is nothing to announce, so its place is easy to find.
 */
function Announce() {
  const api = useApi();
  const queryClient = useQueryClient();
  const release = useAndroidRelease();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const isNew = !!release.data && !release.data.known;

  const announce = async () => {
    if (!release.data) return;
    setState('busy');
    setError(null);
    const r = await api.POST('/v1/admin/app/android', { body: { runtimeVersion: release.data.runtime } });
    if (!r.response.ok) {
      setState('idle');
      return setError(apiMessage(r.error, "Couldn't announce it."));
    }
    setState('done');
    void queryClient.invalidateQueries({ queryKey: ['app', 'android'] });
  };

  return (
    <View style={styles.card}>
      <Text>New Android app</Text>
      <Text variant="small" muted>
        {state === 'done'
          ? 'Announced. Android phones are getting a push.'
          : isNew
            ? 'This app is new. Tell everyone to install it.'
            : release.data
              ? 'Everyone has been told about this one.'
              : 'Install a new Arena on your Android phone, then announce it from there.'}
      </Text>
      {error && <Text color={colors.danger}>{error}</Text>}
      {isNew && state !== 'done' && <Button title="Announce" busy={state === 'busy'} onPress={() => void announce()} />}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" muted accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

/** A sheet on phones (tall in small windows, since lists can grow), a panel from the side elsewhere. */
function Opened({ wide, open, sheetRef, title, onClose, children }: {
  wide: boolean;
  open: boolean;
  sheetRef: RefObject<BottomSheetModal | null>;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (wide) return <SidePanel open={open} title={title} onClose={onClose} width={480}>{children}</SidePanel>;
  return <Sheet ref={sheetRef} title={title} closable={false} tallWhenSmall>{children}</Sheet>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { alignSelf: 'center', gap: space.section },
  top: { marginLeft: -10, minHeight: space.touch },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52, color: colors.text, letterSpacing: 0.6 },
  section: { gap: space.md },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: space.lg, gap: space.sm },
});
