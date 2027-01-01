import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import Constants from 'expo-constants';
import { Info, Layers, LibraryBig, ShieldCheck } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useRouter } from 'expo-router';

import { usePacks } from '@/src/core/cards/api';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { NavRow } from '@/src/core/settings/NavRow';
import { NotificationsGroup } from '@/src/core/settings/NotificationsGroup';
import { MoontonCredit, VersionDetails, VersionSheet } from '@/src/core/settings/VersionSheet';
import { ProfileCard, ProfilePane } from '@/src/core/shell/Profile';
import { appVersionInfo } from '@/src/core/shell/useAppUpdates';
import { useLayout } from '@/src/theme/layout';
import { space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group } from '@/src/ui/List';
import { SidePanel } from '@/src/ui/SidePanel';

/**
 * Settings (PLAN.md 8.6; reshaped 2026-12-12 by the user): the profile card first (name, password,
 * appearance), then for admins one Admin row that opens a page of its own (AdminScreen, owner 2027-01-01),
 * then About (one Version row), and last Sign out (or Sign in). Game accounts arrive with the connector
 * (milestone 11).
 */
export function SettingsScreen() {
  const { me, session } = useSession();
  const router = useRouter();
  const { current } = useLeague();
  const isAdmin = me?.role === 'ADMIN';
  const versionSheet = useRef<BottomSheetModal>(null);
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const { wide } = useLayout();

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

      {isAdmin && <AdminRow />}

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

      <VersionSheet sheetRef={versionSheet} info={version} />
    </ScrollView>
  );
}

/**
 * Settings on tablets and desktops: one page (owner 2026-12-19: no list of sections with a pane beside
 * it, "we can have all of these features inside one"). You first (face, season, recaps, account,
 * appearance), then the same groups phones have: Notifications, Power cards, Admin and About, with Sign out
 * last. What a phone opens in a sheet (Version) opens here in a panel from the side. A desktop sets the groups beside
 * You instead of under it. Guests have You (appearance and Sign in), Power cards and About.
 */
function SettingsWide() {
  const { me, session } = useSession();
  const { current } = useLeague();
  const { desktop, gutter } = useLayout();
  const [versionOpen, setVersionOpen] = useState(false);
  const isAdmin = me?.role === 'ADMIN';
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');

  const groups = (
    <View style={styles.groups}>
      {me && <NotificationsGroup />}

      {current && (
        <Group small title="Power cards">
          <CardsRow />
        </Group>
      )}

      {isAdmin && <AdminRow />}

      <Group small title="About">
        <NavRow
          icon={Info}
          title="Version"
          value={version.version}
          label={`Version ${version.version}. Details, updates and the Android app`}
          onPress={() => setVersionOpen(true)}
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

      <SidePanel open={versionOpen} title={`Arena ${version.version}`} onClose={() => setVersionOpen(false)} width={480}>
        <View style={styles.versionPanel}>
          <VersionDetails info={version} />
          <MoontonCredit />
        </View>
      </SidePanel>
    </>
  );
}

/** Everything only an admin can do is behind this row (AdminScreen). */
function AdminRow() {
  const router = useRouter();
  return (
    <Group>
      <NavRow icon={ShieldCheck} title="Admin" summary="Players, leagues, announcements, tests" onPress={() => router.push('/admin')} />
    </Group>
  );
}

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
