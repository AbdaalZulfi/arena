import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight, CircleUserRound } from 'lucide-react-native';
import { createContext, useContext, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { AppearancePicker } from '@/src/core/settings/AppearancePicker';
import { NameSheet } from '@/src/core/settings/NameSheet';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[words.length - 1]![0]! : name.slice(0, 2)).toUpperCase();
};

const ProfileContext = createContext<() => void>(() => undefined);

/**
 * The profile sheet (user decision 2026-12-12): opened from the button at the top right of every
 * tab. Your name (edit), change password and appearance, then Sign out as the last button; a guest
 * gets appearance and Sign in. One sheet for all tabs, so it lives above them.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const sheet = useRef<BottomSheetModal>(null);
  return (
    <ProfileContext.Provider value={() => sheet.current?.present()}>
      {children}
      <ProfileSheet sheetRef={sheet} />
    </ProfileContext.Provider>
  );
}

/** The header's right-most button: your initials, or a person icon for a guest. */
export function ProfileButton() {
  const open = useContext(ProfileContext);
  const { me } = useSession();
  if (!me) return <IconButton icon={CircleUserRound} label="Profile, sign in and appearance" onPress={open} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Profile, ${me.name}`}
      onPress={open}
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <View style={styles.avatar}>
        <Text variant="label" style={styles.initials} numberOfLines={1}>
          {initialsOf(me.name)}
        </Text>
      </View>
    </Pressable>
  );
}

function ProfileSheet({ sheetRef }: { sheetRef: React.RefObject<BottomSheetModal | null> }) {
  const { me, state, session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const nameSheet = useRef<BottomSheetModal>(null);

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
      <View style={[styles.avatar, styles.avatarLarge]}>
        <Text variant="subheading" style={styles.initials}>
          {initialsOf(me.name)}
        </Text>
      </View>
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Your name, ${me.name}. Change it`}
              onPress={() => nameSheet.current?.present()}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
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
  button: { width: space.touch, height: space.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  pressed: { opacity: 0.7 },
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
  avatarLarge: { width: 48, height: 48 },
  initials: { fontFamily: fonts.bold, color: colors.text },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceRaised },
  value: { maxWidth: '50%' },
});
