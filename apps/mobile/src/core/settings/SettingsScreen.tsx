import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ChevronRight, Download, LogOut } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { WEB_URL } from '@/src/core/config';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { AppearanceSheet, appearanceLabel } from '@/src/core/settings/AppearanceSheet';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { NameSheet } from '@/src/core/settings/NameSheet';
import { versionLabel } from '@/src/core/shell/useAppUpdates';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { SeasonGroup } from '@/src/core/settings/SeasonGroup';
import { gameModules } from '@/src/games/registry';
import { storedAppearance, type AppearanceChoice } from '@/src/theme/appearance';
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
  const queryClient = useQueryClient();
  const nameSheet = useRef<BottomSheetModal>(null);
  const appearanceSheet = useRef<BottomSheetModal>(null);
  const [appearance, setAppearance] = useState<AppearanceChoice>(storedAppearance);
  const saveName = async (name: string): Promise<string | null> => {
    const { data, error } = await session.client.PUT('/v1/me/name', { body: { name } });
    if (error || !data) return apiMessage(error, "Couldn't change your name.");
    await session.updateMe(data);
    await queryClient.invalidateQueries();
    return null;
  };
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
            {versionLabel(Constants.expoConfig?.version ?? '–')}
          </Text>
        </Row>
        <Row
          divider
          onPress={() => appearanceSheet.current?.present()}
          label={`Appearance, ${appearanceLabel(appearance)}. Change it`}>
          <Text style={styles.flex}>Appearance</Text>
          <Text muted>{appearanceLabel(appearance)}</Text>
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
            <Row divider onPress={() => nameSheet.current?.present()} label={`Your name, ${me.name}. Change it`}>
              <Text style={styles.flex}>Your name</Text>
              <Text muted numberOfLines={1} style={styles.value}>
                {me.name}
              </Text>
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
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
      <AppearanceSheet ref={appearanceSheet} current={appearance} onChange={setAppearance} />
      {me && <NameSheet ref={nameSheet} title="Your name" current={me.name} onSave={saveName} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section * 2, gap: space.section },
  flex: { flex: 1 },
  value: { maxWidth: '50%' },
});
