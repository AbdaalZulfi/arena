import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { SeasonGroup } from '@/src/core/settings/SeasonGroup';
import { UsersGroup } from '@/src/core/settings/UsersGroup';
import { gameModules } from '@/src/games/registry';
import { space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

/**
 * Settings (PLAN.md 8.6). Admins see Users, Players, Season, Leagues and the current game's own
 * groups (MLBB: Roles, Mobile Legends); everyone sees About and the sign-in row. Game accounts
 * arrive with the connector (milestone 11).
 */
export function SettingsScreen() {
  const router = useRouter();
  const { session, me, state } = useSession();
  const { current } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
  const ModuleSettings = current ? gameModules[current.gameId]?.Settings : undefined;

  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      <Text variant="title">Settings</Text>

      {isAdmin && (
        <>
          <UsersGroup />
          {current && <PlayersGroup key={`p${current.id}`} leagueId={current.id} />}
          {current && ModuleSettings && <ModuleSettings key={`m${current.id}`} leagueId={current.id} isAdmin={isAdmin} />}
          {current && <SeasonGroup key={`s${current.id}`} leagueId={current.id} />}
          <LeaguesGroup />
        </>
      )}

      <Group title="About">
        <Row>
          <Text style={styles.flex}>Version</Text>
          <Text muted numeric>
            {Constants.expoConfig?.version ?? '–'}
          </Text>
        </Row>
        <Row divider>
          <Text variant="label" muted style={styles.flex}>
            Game data and assets © Moonton. Connector approach informed by ridwaanhall/rone-arena-api (BSD-3-Clause).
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
