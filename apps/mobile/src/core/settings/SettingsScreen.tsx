import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Download, LogOut } from 'lucide-react-native';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { WEB_URL } from '@/src/core/config';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { SeasonGroup } from '@/src/core/settings/SeasonGroup';
import { gameModules } from '@/src/games/registry';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

/**
 * Settings (PLAN.md 8.6). Admins see Players (people and their sign-in), the current game's own groups, Leagues and, last,
 * Season (closing one is the riskiest action); everyone sees About and the sign-in row. Game accounts
 * arrive with the connector (milestone 11).
 */
// The web app offers the Android download, except on iPhones and iPads (no APKs there).
const offerApk = Platform.OS === 'web' && !/iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? '');

export function SettingsScreen() {
  const router = useRouter();
  const { session, me, state } = useSession();
  const { current } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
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
        <Row>
          <Text style={styles.flex}>Version</Text>
          <Text muted numeric>
            {Constants.expoConfig?.version ?? '–'}
          </Text>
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

      <Group>
        {me ? (
          <>
            <Row>
              <View style={styles.flex}>
                <Text variant="label" muted>
                  Signed in as{state.status === 'offline' ? ' (offline)' : ''}
                </Text>
                <Text variant="subheading">{me.name}</Text>
              </View>
              <IconButton icon={LogOut} label="Sign out" onPress={() => session.signOut()} />
            </Row>
            <Row divider onPress={() => router.push('/change-password')} label="Change password">
              <Text style={styles.flex}>Change password</Text>
            </Row>
          </>
        ) : (
          <Row onPress={() => router.push('/sign-in')} label="Sign in">
            <Text style={styles.flex}>Sign in</Text>
          </Row>
        )}
      </Group>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section * 2, gap: space.section },
  flex: { flex: 1 },
});
