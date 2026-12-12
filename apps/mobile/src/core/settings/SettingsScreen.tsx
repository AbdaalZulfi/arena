import Constants from 'expo-constants';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ChevronRight, Download } from 'lucide-react-native';
import { useRef } from 'react';
import { Linking, Platform, ScrollView, StyleSheet } from 'react-native';

import { WEB_URL } from '@/src/core/config';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { VersionSheet } from '@/src/core/settings/VersionSheet';
import { appVersionInfo } from '@/src/core/shell/useAppUpdates';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { SeasonGroup } from '@/src/core/settings/SeasonGroup';
import { gameModules } from '@/src/games/registry';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { Group, Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

/**
 * Settings (PLAN.md 8.6). Admins see Players (people and their sign-in), the current game's own groups, Leagues and, last,
 * Season (closing one is the riskiest action); everyone sees About. Your name, password, appearance and
 * signing in or out are in the profile sheet (top right). Game accounts
 * arrive with the connector (milestone 11).
 */
// The web app offers the Android download, except on iPhones and iPads (no APKs there).
const offerApk = Platform.OS === 'web' && !/iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? '');

export function SettingsScreen() {
  const { me } = useSession();
  const { current } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
  const versionSheet = useRef<BottomSheetModal>(null);
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const ModuleSettings = current ? gameModules[current.gameId]?.Settings : undefined;

  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      {isAdmin && (
        <>
          {current && <PlayersGroup key={`p${current.id}`} leagueId={current.id} />}
          {current && ModuleSettings && <ModuleSettings key={`m${current.id}`} leagueId={current.id} isAdmin={isAdmin} />}
          <LeaguesGroup />
          {current && <SeasonGroup key={`s${current.id}`} leagueId={current.id} />}
        </>
      )}

      <Group title="About">
        <Row onPress={() => versionSheet.current?.present()} label={`Version ${version.version}. Details and updates`}>
          <Text style={styles.flex}>Version</Text>
          <Text muted numeric>
            {version.version}
          </Text>
          <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
        </Row>
        {offerApk && (
          <Row divider onPress={() => void Linking.openURL(`${WEB_URL}/arena.apk`)} label="Get the Android app">
            <Text style={styles.flex}>Get the Android app</Text>
            <Download size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </Row>
        )}
        <Row divider>
          <Text variant="label" muted style={styles.flex}>
            Game data and assets © Moonton.
          </Text>
        </Row>
      </Group>

      <VersionSheet sheetRef={versionSheet} info={version} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section * 2, gap: space.section },
  flex: { flex: 1 },
});
