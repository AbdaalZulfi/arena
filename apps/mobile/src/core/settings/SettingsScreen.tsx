import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { colors, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/**
 * Settings (PLAN.md 8.6). Milestone 5 has About and the signed-in row; the game accounts and admin
 * groups arrive in milestone 10.
 */
export function SettingsScreen() {
  const router = useRouter();
  const { session, me, state } = useSession();

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <Text variant="title">Settings</Text>

      <Group title="About">
        <Row>
          <Text style={styles.flex}>Version</Text>
          <Text muted numeric>{Constants.expoConfig?.version ?? '–'}</Text>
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
            <Pressable accessibilityRole="button" accessibilityLabel="Change password" onPress={() => router.push('/change-password')}>
              <Row divider>
                <Text style={styles.flex}>Change password</Text>
              </Row>
            </Pressable>
          </>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Sign in" onPress={() => router.push('/sign-in')}>
            <Row>
              <Text style={styles.flex}>Sign in</Text>
            </Row>
          </Pressable>
        )}
      </Group>
    </ScrollView>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      {title && (
        <Text variant="label" muted>
          {title}
        </Text>
      )}
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({ divider, children }: { divider?: boolean; children: React.ReactNode }) {
  return <View style={[styles.row, divider && styles.divider]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { padding: space.edge, gap: space.section },
  group: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
