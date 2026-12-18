import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import Constants from 'expo-constants';
import { Bell, ChevronRight, CircleUserRound, Image as ImageIcon, Info, Trophy, Users, type LucideIcon, Layers, LibraryBig } from 'lucide-react-native';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useRouter } from 'expo-router';

import { usePacks } from '@/src/core/cards/api';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { LeaguesGroup } from '@/src/core/settings/LeaguesGroup';
import { NotificationsGroup } from '@/src/core/settings/NotificationsGroup';
import { PlayersGroup } from '@/src/core/settings/PlayersGroup';
import { MoontonCredit, VersionDetails, VersionSheet } from '@/src/core/settings/VersionSheet';
import { MyAvatar, ProfileCard, ProfilePane } from '@/src/core/shell/Profile';
import { appVersionInfo } from '@/src/core/shell/useAppUpdates';
import { gameModules } from '@/src/games/registry';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { IconPlate } from '@/src/ui/IconPlate';
import type { PressState } from '@/src/ui/pressState';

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

type Section = 'you' | 'notifications' | 'cards' | 'players' | 'leagues' | 'game' | 'version';

/**
 * Settings on tablets and desktops (PLAN.md 8, user decision 2026-12-17): a list on the left (You,
 * Notifications, the admin's Players and Leagues, Version; Sign out at the bottom) and the
 * one picked open in a pane beside it instead of a sheet, with the sheets' own content. You is open
 * first. Guests have You (appearance and Sign in) and Version.
 */
function SettingsWide() {
  const { me, session } = useSession();
  const { current } = useLeague();
  const { desktop, gutter } = useLayout();
  const { width } = useWindowDimensions();
  const [picked, setPicked] = useState<Section>('you');
  const isAdmin = me?.role === 'ADMIN';
  const version = appVersionInfo(Constants.expoConfig?.version ?? '–');
  const AdminRows = current ? gameModules[current.gameId]?.AdminRows : undefined;

  const items: { key: Section; title: string; icon?: LucideIcon }[] = [
    { key: 'you', title: me ? 'You' : 'Guest' },
    ...(me ? [{ key: 'notifications' as const, title: 'Notifications', icon: Bell }] : []),
    ...(current ? [{ key: 'cards' as const, title: 'Power cards', icon: Layers }] : []),
    ...(isAdmin && current ? [{ key: 'players' as const, title: 'Players', icon: Users }] : []),
    ...(isAdmin ? [{ key: 'leagues' as const, title: 'Leagues', icon: Trophy }] : []),
    ...(isAdmin && AdminRows ? [{ key: 'game' as const, title: 'Paintings', icon: ImageIcon }] : []),
    { key: 'version', title: 'Version', icon: Info },
  ];
  // Signing out (or a league switch) can take the picked one away: back to You.
  const shown = items.some((i) => i.key === picked) ? picked : 'you';
  const listWidth = desktop ? (width >= PANEL_MIN ? 320 : 240) : 250;

  const pane = (() => {
    switch (shown) {
      case 'you':
        return <ProfilePane />;
      case 'notifications':
        return <NotificationsGroup bare />;
      case 'cards':
        return (
          <Group small>
            <CardsRow />
          </Group>
        );
      case 'players':
        return current ? <PlayersGroup key={`p${current.id}`} leagueId={current.id} /> : null;
      case 'leagues':
        return <LeaguesGroup />;
      case 'game':
        return AdminRows && current ? (
          <Group small>
            <AdminRows leagueId={current.id} />
          </Group>
        ) : null;
      case 'version':
        return <VersionDetails info={version} />;
    }
  })();
  const title = shown === 'version' ? `Arena ${version.version}` : items.find((i) => i.key === shown)?.title;

  return (
    <View style={[styles.wide, { paddingHorizontal: gutter, gap: desktop && width >= PANEL_MIN ? 48 : 32 }]}>
      <ScrollView style={{ width: listWidth, flexGrow: 0 }} contentContainerStyle={styles.list}>
        {items.map((item) => {
          const on = item.key === shown;
          const Icon = item.icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={item.key === 'you' && me ? `You, ${me.name}` : item.title}
              onPress={() => setPicked(item.key)}
              style={({ pressed, hovered }: PressState) => [styles.item, on && styles.itemOn, (pressed || hovered) && !on && styles.itemHover]}>
              <View style={styles.itemIcon}>
                {Icon ? (
                  <Icon size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
                ) : me ? (
                  <MyAvatar size={38} />
                ) : (
                  <CircleUserRound size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
                )}
              </View>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {item.title}
              </Text>
              {item.key === 'version' && (
                <Text muted numeric>
                  {version.version}
                </Text>
              )}
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            </Pressable>
          );
        })}
        {/* Signing out is the last thing (user decision 2026-12-12); a guest signs in from You, open beside it. */}
        {me && (
          <View style={styles.signOut}>
            <Button title="Sign out" kind="danger" onPress={() => void session.signOut()} />
          </View>
        )}
      </ScrollView>

      <ScrollView style={styles.flex} contentContainerStyle={styles.pane} keyboardShouldPersistTaps="handled">
        {shown !== 'you' && (
          <View style={styles.paneHead}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
              {title}
            </Text>
            {shown === 'version' && <MoontonCredit />}
          </View>
        )}
        <View key={shown} style={[styles.paneBody, shown === 'you' && styles.paneYou]}>
          {pane}
        </View>
      </ScrollView>
    </View>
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
  wide: { flex: 1, flexDirection: 'row', width: '100%', maxWidth: 1360, alignSelf: 'center' },
  list: { paddingTop: space.lg, paddingBottom: space.section, gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: space.md, borderRadius: radius.control },
  itemOn: { backgroundColor: colors.surface },
  itemHover: { backgroundColor: colors.surface, opacity: 0.8 },
  itemIcon: { width: 38, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { flex: 1, fontFamily: fonts.medium },
  signOut: { marginTop: 26 },
  pane: { paddingTop: space.lg, paddingBottom: space.section * 2 },
  paneHead: { flexDirection: 'row', alignItems: 'center', minHeight: space.touch, marginBottom: space.md, maxWidth: 760 },
  paneBody: { gap: space.md, maxWidth: 760 },
  paneYou: { maxWidth: undefined },
  flex: { flex: 1 },
});
