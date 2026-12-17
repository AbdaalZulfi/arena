import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Check, ChevronRight, CircleUserRound, Share2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { AppearancePicker } from '@/src/core/settings/AppearancePicker';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { gameModules } from '@/src/games/registry';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { SheetTextInput } from '@/src/ui/SheetTextInput';
import { Text } from '@/src/ui/Text';

/** Your avatar: the league's game draws it (MLBB: your hero face); else your initials. */
export function MyAvatar({ size }: { size: number }) {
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
 * face (MLBB: your hero), name and role; tapping it opens the profile sheet: your face and season,
 * your name, change password, appearance. Sign out sits at the bottom of Settings; a guest's sheet
 * has Sign in too.
 */
export function ProfileCard() {
  const { me, state } = useSession();
  const sheet = useRef<BottomSheetModal>(null);
  const subtitle = me
    ? `${me.role === 'ADMIN' ? 'Admin' : 'Player'}${state.status === 'offline' ? ', offline' : ''}`
    : 'Not signed in';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={me ? `Your profile, ${me.name}` : 'Guest profile and appearance'}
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
            {me ? me.name : 'Guest'}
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
  const { me } = useSession();
  const router = useRouter();
  const go = (path: Href) => {
    sheetRef.current?.dismiss();
    router.push(path);
  };
  return (
    <Sheet ref={sheetRef} title={me ? me.name : 'Profile'} closable={false} hideHeader tallWhenSmall>
      <ProfileBody go={go} />
    </Sheet>
  );
}

/**
 * "You" in Settings on tablets and desktops (PLAN.md 8, user decision 2026-12-17): the profile
 * sheet's content in the pane beside the list. On a desktop your poster sits beside it as a
 * thumbnail with Share (it opens /poster) instead of the "Your poster" row. A guest gets Sign in here.
 */
export function ProfilePane() {
  const { me } = useSession();
  const router = useRouter();
  const { desktop } = useLayout();
  const { width } = useWindowDimensions();
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const Preview = current ? gameModules[current.gameId]?.PosterPreview : undefined;
  const member = !!me && !!core.data?.members.some((m) => m.userId === me.id);
  const poster = desktop && member && !!Preview && !!current && !!me;
  const posterWidth = width >= PANEL_MIN ? 250 : 200;
  return (
    <View style={[styles.pane, poster && styles.paneTwo]}>
      <View style={styles.paneMain}>
        <ProfileBody go={(path) => router.push(path)} posterRow={!poster} signIn />
      </View>
      {poster && Preview && current && me && (
        <View style={[styles.posterSide, { width: posterWidth }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Your poster, to share" onPress={() => router.push('/poster')} style={({ pressed }) => pressed && styles.pressed}>
            <Preview leagueId={current.id} userId={me.id} width={posterWidth} />
          </Pressable>
          <Button title="Share poster" kind="quiet" onPress={() => router.push('/poster')} />
        </View>
      )}
    </View>
  );
}

/**
 * What the profile shows (the sheet on phones, Settings' pane on big screens): your face and season,
 * your poster and recaps, your name, change password, appearance. `posterRow`: false when the poster
 * is shown beside it. `signIn`: a guest gets the Sign in button here (the pane).
 */
function ProfileBody({ go, posterRow = true, signIn }: { go: (path: Href) => void; posterRow?: boolean; signIn?: boolean }) {
  const { me, state, session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { current } = useLeague();
  const module = current ? gameModules[current.gameId] : undefined;
  const Hero = module?.ProfileHero;
  const core = useLeagueCore(current?.id ?? null);
  const member = !!me && !!core.data?.members.some((m) => m.userId === me.id);
  // The seasons that are over, newest first (the API's order).
  const ended = (core.data?.seasons ?? []).filter((s) => s.endedAt);

  const saveName = async (name: string): Promise<string | null> => {
    const { data, error } = await session.client.PUT('/v1/me/name', { body: { name } });
    if (error || !data) return apiMessage(error, "Couldn't change your name.");
    await session.updateMe(data);
    await queryClient.invalidateQueries();
    return null;
  };
  const subtitle = me
    ? [me.role === 'ADMIN' ? 'Admin' : 'Player', current?.name, state.status === 'offline' ? 'offline' : null].filter(Boolean).join(' · ')
    : '';
  const recaps = module?.SeasonRecap ? ended.slice(0, 3) : [];

  return (
    <>
      {me ? (
        Hero && current ? (
          <Hero leagueId={current.id} userId={me.id} name={me.name} subtitle={subtitle} />
        ) : (
          <View style={styles.plainHero}>
            <MyAvatar size={96} />
            <Text variant="title" numberOfLines={1}>
              {me.name}
            </Text>
            <Text variant="label" muted>
              {subtitle}
            </Text>
          </View>
        )
      ) : (
        <View style={styles.plainHero}>
          <View style={[styles.avatar, styles.guestAvatar]}>
            <CircleUserRound size={44} strokeWidth={1.5} color={colors.textMuted} />
          </View>
          <Text variant="title">Welcome to Arena</Text>
          <Text muted style={styles.center}>
            {signIn
              ? 'Sign in to record matches. Everything else works without an account.'
              : 'Sign in (at the bottom of Settings) to record matches. Everything else works without an account.'}
          </Text>
          {signIn && (
            <View style={styles.signIn}>
              <Button title="Sign in" onPress={() => router.push('/sign-in')} />
            </View>
          )}
        </View>
      )}

      {me && member && module?.SeasonPoster && (posterRow || recaps.length > 0) && (
        <View style={styles.section}>
          <Text variant="label" muted>
            Show off
          </Text>
          <View style={styles.card}>
            {posterRow && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Your poster, to share"
                onPress={() => go('/poster')}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <Text style={styles.flex}>Your poster</Text>
                <Share2 size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              </Pressable>
            )}
            {recaps.map((s, i) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={`${s.name} recap`}
                onPress={() => go({ pathname: '/recap/[seasonId]', params: { seasonId: String(s.id) } })}
                style={({ pressed }) => [styles.row, (posterRow || i > 0) && styles.divider, pressed && styles.rowPressed]}>
                <Text style={styles.flex}>{s.name} recap</Text>
                <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {me && (
        <View style={styles.section}>
          <Text variant="label" muted>
            Account
          </Text>
          <View style={styles.card}>
            <NameField current={me.name} onSave={saveName} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change password"
              onPress={() => go('/change-password')}
              style={({ pressed }) => [styles.row, styles.divider, pressed && styles.rowPressed]}>
              <Text style={styles.flex}>Change password</Text>
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      )}

      <AppearancePicker />
    </>
  );
}

/**
 * Your name, edited in place (user decision 2026-12-12: no sheet for it). Type and press done, or
 * tap away: it saves when it changed; the rules are the API's (1-40 letters, digits, spaces and
 * .'_-, nobody else may have it). A tick shows it saved; an error shows under it.
 */
function NameField({ current, onSave }: { current: string; onSave: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState<string>(current);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState<boolean>(false);
  useEffect(() => setName(current), [current]);

  const commit = async () => {
    const trimmed = name.trim();
    if (trimmed === current) return setName(current);
    if (!trimmed) {
      setName(current);
      return setError('Your name can\'t be empty.');
    }
    setError(null);
    setState('saving');
    const problem = await onSave(trimmed);
    if (problem) {
      setState('idle');
      return setError(problem);
    }
    setState('saved');
    setTimeout(() => setState('idle'), 1600);
  };

  return (
    <>
      <View style={[styles.row, styles.nameRow, focused && styles.nameFocused]}>
        <Text style={styles.nameLabel}>Your name</Text>
        <SheetTextInput
          value={name}
          onChangeText={(t: string) => {
            setName(t);
            if (error) setError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            void commit();
          }}
          onSubmitEditing={() => void commit()}
          maxLength={40}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel="Your name"
          style={styles.nameInput}
        />
        {state === 'saving' ? (
          <ActivityIndicator size="small" color={colors.textMuted} />
        ) : state === 'saved' ? (
          <Check size={iconSize.sm} strokeWidth={2.25} color={colors.ok} accessibilityLabel="Saved" />
        ) : null}
      </View>
      {error && (
        <Text variant="small" color={colors.danger} style={styles.nameError}>
          {error}
        </Text>
      )}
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
  guestAvatar: { width: 96, height: 96 },
  plainHero: { alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  center: { textAlign: 'center' },
  section: { gap: space.sm, marginTop: space.sm },
  nameRow: { gap: space.sm },
  nameFocused: { backgroundColor: colors.surfaceRaised },
  nameLabel: { minWidth: 92 },
  nameInput: { flex: 1, minHeight: 44, textAlign: 'right', color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  nameError: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  initials: { fontFamily: fonts.bold, color: colors.text },
  flex: { flex: 1 },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceRaised },
  value: { maxWidth: '50%' },
  signIn: { alignSelf: 'stretch', marginVertical: space.sm },
  // Settings' pane on big screens: the profile, and on a desktop the poster beside it.
  pane: { gap: space.md },
  paneTwo: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
  paneMain: { flex: 1, minWidth: 0, maxWidth: 640, gap: space.md },
  posterSide: { gap: 14 },
  pressed: { opacity: 0.8 },
});
