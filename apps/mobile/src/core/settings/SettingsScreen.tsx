import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import Constants from 'expo-constants';
import { CalendarRange, ChevronRight, Gamepad2, Info, Trophy, Users, type LucideIcon } from 'lucide-react-native';
import { useRef, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useRouter } from 'expo-router';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { NotificationsGroup } from '@/src/core/settings/NotificationsGroup';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { SeasonGroup } from '@/src/core/settings/SeasonGroup';
import { VersionSheet } from '@/src/core/settings/VersionSheet';
import { ProfileCard } from '@/src/core/shell/Profile';
import { appVersionInfo } from '@/src/core/shell/useAppUpdates';
import { gameModules } from '@/src/games/registry';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/**
 * Settings (PLAN.md 8.6; reshaped 2026-12-12 by the user): the profile card first (name, password,
 * appearance), then for admins a Manage list whose rows open sheets (players, the game's own
 * settings, leagues, season), then About (one Version row), and last Sign out (or Sign in). Game accounts arrive with
 * the connector (milestone 11).
 */
export function SettingsScreen() {
  const { me, session } = useSession();
  const router = useRouter();
  const { current, leagues } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
  const players = useRef<BottomSheetModal>(null);
  const game = useRef<BottomSheetModal>(null);
  const leaguesSheet = useRef<BottomSheetModal>(null);
  const season = useRef<BottomSheetModal>(null);
  const versionSheet = useRef<BottomSheetModal>(null);
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const module = current ? gameModules[current.gameId] : undefined;
  const ModuleSettings = module?.Settings;

  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      <ProfileCard />

      {me && <NotificationsGroup />}

      {isAdmin && (
        <Group small title="Manage">
          {current && (
            <NavRow icon={Users} title="Players" summary="Add, rename, give logins" onPress={() => players.current?.present()} />
          )}
          {current && ModuleSettings && module?.settingsRow && (
            <NavRow
              divider
              icon={Gamepad2}
              title={module.settingsRow.title}
              summary={module.settingsRow.summary}
              onPress={() => game.current?.present()}
            />
          )}
          <NavRow
            divider={!!current}
            icon={Trophy}
            title="Leagues"
            summary={leagues.length === 1 ? '1 league' : `${leagues.length} leagues`}
            onPress={() => leaguesSheet.current?.present()}
          />
          {current && (
            <NavRow divider icon={CalendarRange} title="Season" summary="Close it and start the next" onPress={() => season.current?.present()} />
          )}
        </Group>
      )}

      <Group small title="About">
        <NavRow
          icon={Info}
          title="Version"
          value={version.version}
          label={`Version ${version.version}. Details, updates and the Android app`}
          onPress={() => versionSheet.current?.present()}
        />
      </Group>

      {/* Signing in or out is the last thing on the page (user decision 2026-12-12). */}
      {me ? (
        <Button title="Sign out" kind="danger" onPress={() => void session.signOut()} />
      ) : (
        <Button title="Sign in" onPress={() => router.push('/sign-in')} />
      )}

      {isAdmin && current && (
        <>
          <SectionSheet sheetRef={players} title="Players">
            <PlayersGroup key={`p${current.id}`} leagueId={current.id} />
          </SectionSheet>
          {ModuleSettings && module?.settingsRow && (
            <SectionSheet sheetRef={game} title={module.settingsRow.title}>
              <ModuleSettings key={`m${current.id}`} leagueId={current.id} isAdmin={isAdmin} />
            </SectionSheet>
          )}
          <SectionSheet sheetRef={season} title="Season">
            <SeasonGroup key={`s${current.id}`} leagueId={current.id} />
          </SectionSheet>
        </>
      )}
      {isAdmin && (
        <SectionSheet sheetRef={leaguesSheet} title="Leagues">
          <LeaguesGroup />
        </SectionSheet>
      )}
      <VersionSheet sheetRef={versionSheet} info={version} />
    </ScrollView>
  );
}

/** A settings row that opens a sheet: icon, title, a line under it or a value, chevron. */
function NavRow({
  icon: Icon,
  title,
  summary,
  value,
  label,
  divider,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  summary?: string;
  value?: string;
  label?: string;
  divider?: boolean;
  onPress: () => void;
}) {
  return (
    <Row divider={divider} onPress={onPress} label={label ?? (summary ? `${title}, ${summary}` : title)}>
      <View style={styles.icon}>
        <Icon size={iconSize.sm} strokeWidth={iconStroke} color={colors.text} />
      </View>
      <View style={styles.flex}>
        <Text numberOfLines={1}>{title}</Text>
        {summary ? (
          <Text variant="small" muted numberOfLines={1}>
            {summary}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text muted numeric>
          {value}
        </Text>
      ) : null}
      <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
    </Row>
  );
}

/** A Manage section in its own sheet; tall in small windows, since lists can grow. */
function SectionSheet({ sheetRef, title, children }: { sheetRef: RefObject<BottomSheetModal | null>; title: string; children: ReactNode }) {
  return (
    <Sheet ref={sheetRef} title={title} closable={false} tallWhenSmall>
      {children}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section * 2, gap: space.section },
  flex: { flex: 1 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
});
