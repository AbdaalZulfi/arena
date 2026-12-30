import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import Constants from 'expo-constants';
import { ChevronRight, Info, Trophy, Users, type LucideIcon, Layers, LibraryBig } from 'lucide-react-native';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useRouter } from 'expo-router';

import { usePacks } from '@/src/core/cards/api';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { NotificationsGroup } from '@/src/core/settings/NotificationsGroup';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { MoontonCredit, VersionDetails, VersionSheet } from '@/src/core/settings/VersionSheet';
import { ProfileCard, ProfilePane } from '@/src/core/shell/Profile';
import { appVersionInfo } from '@/src/core/shell/useAppUpdates';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { SidePanel } from '@/src/ui/SidePanel';
import { Text } from '@/src/ui/Text';
import { IconPlate } from '@/src/ui/IconPlate';

/**
 * Settings (PLAN.md 8.6; reshaped 2026-12-12 by the user): the profile card first (name, password,
 * appearance), then for admins a Manage list whose rows open sheets (players, leagues;
 * no Season row, user decision 2026-12-17), then About (one Version row), and last Sign out (or Sign in). Game accounts arrive with
 * the connector (milestone 11).
 */
export function SettingsScreen() {
  const { me, session } = useSession();
  const router = useRouter();
  const { current, leagues } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
  const players = useRef<BottomSheetModal>(null);
  const leaguesSheet = useRef<BottomSheetModal>(null);
  const versionSheet = useRef<BottomSheetModal>(null);
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const { wide } = useLayout();
  const AdminRows = current ? gameModules[current.gameId]?.AdminRows : undefined;

  if (wide) return <SettingsWide />;
  return (
    <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
      <ProfileCard />

      {me && <NotificationsGroup />}

      {current && (
        <Group small title="Power cards">
          <CardsRow />
        </Group>
      )}

      {isAdmin && (
        <Group small title="Manage">
          {current && (
            <NavRow icon={Users} title="Players" summary="Add, rename, give logins" onPress={() => players.current?.present()} />
          )}
          <NavRow
            divider={!!current}
            icon={Trophy}
            title="Leagues"
            summary={leagues.length === 1 ? '1 league' : `${leagues.length} leagues`}
            onPress={() => leaguesSheet.current?.present()}
          />
          {AdminRows && current && <AdminRows leagueId={current.id} divider />}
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
        <SectionSheet sheetRef={players} title="Players">
          <PlayersGroup key={`p${current.id}`} leagueId={current.id} />
        </SectionSheet>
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

type Panel = 'players' | 'leagues' | 'version';

/**
 * Settings on tablets and desktops: one page (owner 2026-12-19: no list of sections with a pane beside
 * it, "we can have all of these features inside one"). You first (face, season, recaps, account,
 * appearance), then the same groups phones have: Notifications, Power cards, the admin's panel (Players,
 * Leagues, the game's own rows such as Paintings) and About, with Sign out last. What a phone opens in a
 * sheet (Players, Leagues, Version) opens here in a panel from the side. A desktop sets the groups beside
 * You instead of under it. Guests have You (appearance and Sign in), Power cards and About.
 */
function SettingsWide() {
  const { me, session } = useSession();
  const { current, leagues } = useLeague();
  const { desktop, gutter } = useLayout();
  const [panel, setPanel] = useState<Panel | null>(null);
  const isAdmin = me?.role === 'ADMIN';
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const AdminRows = current ? gameModules[current.gameId]?.AdminRows : undefined;

  const groups = (
    <View style={styles.groups}>
      {me && <NotificationsGroup />}

      {current && (
        <Group small title="Power cards">
          <CardsRow />
        </Group>
      )}

      {isAdmin && (
        <Group small title="Admin panel">
          {current && <NavRow icon={Users} title="Players" summary="Add, rename, give logins" onPress={() => setPanel('players')} />}
          <NavRow
            divider={!!current}
            icon={Trophy}
            title="Leagues"
            summary={leagues.length === 1 ? '1 league' : `${leagues.length} leagues`}
            onPress={() => setPanel('leagues')}
          />
          {AdminRows && current && <AdminRows leagueId={current.id} divider />}
        </Group>
      )}

      <Group small title="About">
        <NavRow
          icon={Info}
          title="Version"
          value={version.version}
          label={`Version ${version.version}. Details, updates and the Android app`}
          onPress={() => setPanel('version')}
        />
      </Group>

      {/* Signing out is the last thing on the page (user decision 2026-12-12); a guest signs in from You. */}
      {me && <Button title="Sign out" kind="danger" onPress={() => void session.signOut()} />}
    </View>
  );

  return (
    <>
      <ScrollView contentContainerStyle={[styles.wide, { paddingHorizontal: gutter }]} keyboardShouldPersistTaps="handled">
        {desktop ? (
          <View style={styles.columns}>
            <View style={styles.flex}>
              <ProfilePane />
            </View>
            <View style={styles.flex}>{groups}</View>
          </View>
        ) : (
          <View style={styles.column}>
            <ProfilePane />
            {groups}
          </View>
        )}
      </ScrollView>

      {isAdmin && current && (
        <SidePanel open={panel === 'players'} title="Players" onClose={() => setPanel(null)} width={480}>
          <PlayersGroup key={`p${current.id}`} leagueId={current.id} />
        </SidePanel>
      )}
      {isAdmin && (
        <SidePanel open={panel === 'leagues'} title="Leagues" onClose={() => setPanel(null)} width={480}>
          <LeaguesGroup />
        </SidePanel>
      )}
      <SidePanel open={panel === 'version'} title={`Arena ${version.version}`} onClose={() => setPanel(null)} width={480}>
        <View style={styles.versionPanel}>
          <VersionDetails info={version} onLeave={() => setPanel(null)} />
          <MoontonCredit />
        </View>
      </SidePanel>
    </>
  );
}

/** A settings row that opens a sheet: icon, title, a line under it or a value, chevron. */
/**
 * Power cards in one row (owner 2026-12-18): My packs (your packs to scratch and your cards; every card
 * is a sheet there). A guest sees every card.
 */
function CardsRow() {
  const router = useRouter();
  const { me } = useSession();
  const { current } = useLeague();
  const packs = usePacks(me ? (current?.id ?? null) : null);
  const sealed = (packs.data ?? []).filter((p) => p.openedAt == null).length;
  if (!me) return <NavRow icon={LibraryBig} title="Power cards" summary="Every card and how to win it" onPress={() => router.push('/cards/all')} />;
  return (
    <NavRow icon={Layers} title="My packs" summary={sealed > 0 ? (sealed === 1 ? '1 pack to scratch' : `${sealed} packs to scratch`) : 'Your power cards'}
      onPress={() => router.push('/cards/mine')} />
  );
}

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
      <IconPlate icon={Icon} />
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
  wide: { width: '100%', maxWidth: 1360, alignSelf: 'center', paddingTop: space.lg, paddingBottom: space.section * 2 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 48 },
  // As wide as You's own pane (640), so the groups under it line up with it.
  column: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: space.section },
  groups: { gap: space.section },
  versionPanel: { gap: space.lg },
  flex: { flex: 1 },
});
