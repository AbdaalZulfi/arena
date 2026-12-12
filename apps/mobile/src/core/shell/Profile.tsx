import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight, CircleUserRound } from 'lucide-react-native';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { AppearancePicker } from '@/src/core/settings/AppearancePicker';
import { NameSheet } from '@/src/core/settings/NameSheet';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/** Your avatar: the league's game draws it (MLBB: your hero face); else your initials. */
function MyAvatar({ size }: { size: number }) {
  const { me } = useSession();
  const { current } = useLeague();
  const Avatar = current ? gameModules[current.gameId]?.ProfileAvatar : undefined;
  if (!me) return null;
  if (Avatar && current) return <Avatar leagueId={current.id} userId={me.id} name={me.name} size={size} />;
  return (
    <View style={[styles.avatar, { width: size, height: size }]}>
      <Text variant="subheading" style={styles.initials}>
        {initialsOf(me.name)}
      </Text>
    </View>
  );
}

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[words.length - 1]![0]! : name.slice(0, 2)).toUpperCase();
};

/**
 * The profile card at the top of Settings (user decision 2026-12-12: not a header button). Your
 * face (MLBB: your hero), name and role; tapping it opens the profile sheet: your name (edit), change password,
 * appearance, then Sign out. A guest's card says Sign in and opens appearance and Sign in.
 */
export function ProfileCard() {
  const { me, state } = useSession();
  const sheet = useRef<BottomSheetModal>(null);
  const subtitle = me
    ? `${me.role === 'ADMIN' ? 'Admin' : 'Player'}${state.status === 'offline' ? ', offline' : ''}`
    : 'Record matches and change the look';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={me ? `Your profile, ${me.name}` : 'Sign in and appearance'}
        onPress={() => sheet.current?.present()}
        style={({ pressed }) => [styles.profileCard, pressed && styles.rowPressed]}>
        {me ? (
          <MyAvatar size={40} />
        ) : (
          <View style={[styles.avatar, styles.avatarCard]}>
            <CircleUserRound size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.flex}>
          <Text variant="subheading" numberOfLines={1}>
            {me ? me.name : 'Sign in'}
          </Text>
          <Text variant="small" muted numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
      <ProfileSheet sheetRef={sheet} />
    </>
  );
}

function ProfileSheet({ sheetRef }: { sheetRef: React.RefObject<BottomSheetModal | null> }) {
  const { me, state, session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const nameSheet = useRef<BottomSheetModal>(null);
  const { current } = useLeague();
  const FacePicker = current ? gameModules[current.gameId]?.ProfileFacePicker : undefined;

  const saveName = async (name: string): Promise<string | null> => {
    const { data, error } = await session.client.PUT('/v1/me/name', { body: { name } });
    if (error || !data) return apiMessage(error, "Couldn't change your name.");
    await session.updateMe(data);
    await queryClient.invalidateQueries();
    return null;
  };
  const go = (path: '/change-password' | '/sign-in') => {
    sheetRef.current?.dismiss();
    router.push(path);
  };

  const heading = me ? (
    <View style={styles.who}>
      <MyAvatar size={48} />
      <View style={styles.flex}>
        <Text variant="heading" numberOfLines={1}>
          {me.name}
        </Text>
        <Text variant="small" muted numberOfLines={1}>
          {me.role === 'ADMIN' ? 'Admin' : 'Player'}
          {state.status === 'offline' ? ', offline' : ''}
        </Text>
      </View>
    </View>
  ) : undefined;

  return (
    <>
      <Sheet
        ref={sheetRef}
        title={me ? me.name : 'Profile'}
        heading={heading}
        closable={false}>
        {me ? (
          <View style={styles.card}>
            {FacePicker && current ? <FacePicker leagueId={current.id} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Your name, ${me.name}. Change it`}
              onPress={() => nameSheet.current?.present()}
              style={({ pressed }) => [styles.row, !!FacePicker && styles.divider, pressed && styles.rowPressed]}>
              <Text style={styles.flex}>Your name</Text>
              <Text muted numberOfLines={1} style={styles.value}>
                {me.name}
              </Text>
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change password"
              onPress={() => go('/change-password')}
              style={({ pressed }) => [styles.row, styles.divider, pressed && styles.rowPressed]}>
              <Text style={styles.flex}>Change password</Text>
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : (
          <Text muted>Sign in to record matches. Everything else works without an account.</Text>
        )}
        <AppearancePicker />
        {me ? (
          <Button
            title="Sign out"
            kind="danger"
            onPress={() => {
              sheetRef.current?.dismiss();
              void session.signOut();
            }}
          />
        ) : (
          <Button title="Sign in" onPress={() => go('/sign-in')} />
        )}
      </Sheet>
      {me && <NameSheet ref={nameSheet} title="Your name" current={me.name} onSave={saveName} stack="push" />}
    </>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarCard: { width: 40, height: 40 },
  initials: { fontFamily: fonts.bold, color: colors.text },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceRaised },
  value: { maxWidth: '50%' },
});
