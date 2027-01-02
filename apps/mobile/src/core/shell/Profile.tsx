import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Award, Camera, Check, ChevronLeft, ChevronRight, CircleDashed, CircleUserRound, Clapperboard, ImageOff, KeyRound, Pencil, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { BorderSwatch, Face } from '@/src/core/faces/Face';
import { useBorders, usePhotoActions } from '@/src/core/faces/FaceActions';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { AppearanceRows } from '@/src/core/settings/AppearancePicker';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useWorn } from '@/src/core/tags/api';
import { Emblem, INK } from '@/src/core/tags/Tag';
import { Worn } from '@/src/core/tags/Worn';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { SheetTextInput } from '@/src/ui/SheetTextInput';
import { Spotlight } from '@/src/ui/Spotlight';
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

/** The profile card at the top of Settings (user decision 2026-12-12: not a header button): it opens your profile. */
export function ProfileCard() {
  const { me, state } = useSession();
  const router = useRouter();
  const subtitle = me
    ? `${me.role === 'ADMIN' ? 'Admin' : 'Player'}${state.status === 'offline' ? ', offline' : ''}`
    : 'Not signed in';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={me ? `Your profile, ${me.name}` : 'Guest profile and appearance'}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => [styles.profileCard, pressed && styles.rowPressed]}>
      {me ? (
        <MyAvatar size={40} />
      ) : (
        <View style={[styles.avatar, styles.avatarCard]}>
          <CircleUserRound size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
        </View>
      )}
      <View style={styles.flex}>
        <Worn userId={me?.id} size={24}>
          <Text variant="subheading" numberOfLines={1}>
            {me ? me.name : 'Guest'}
          </Text>
        </Worn>
        <Text variant="small" muted numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
    </Pressable>
  );
}

/** Your profile, a page of its own (owner 2027-01-02: "this needs to be a page and not a bottom sheet"). */
export function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section * 2, paddingHorizontal: gutter }}>
      <View style={styles.page}>
        <ProfileBody bleed={gutter} />
        <View style={styles.back}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} />
        </View>
      </View>
    </ScrollView>
  );
}

/** "You" in Settings on tablets and desktops (PLAN.md 8, user decision 2026-12-17): the same, beside the list. */
export function ProfilePane() {
  return (
    <View style={styles.page}>
      <ProfileBody bleed={0} signIn />
    </View>
  );
}

const STAGE = 268;
const FACE = 148;

/**
 * Your profile (redone 2027-01-02; owner: "I'm managing the name that I want, my tag, the border I want to
 * keep"): your face in the spotlight with your name and tag, then one list: your tags and borders (each a page
 * of its own; plain rows, "huge cards look very ugly") and the rest. No season numbers: those are on Stats. `bleed`: how far the
 * light reaches past the page's padding. `signIn`: a guest gets the Sign in button here (the pane).
 */
function ProfileBody({ bleed, signIn }: { bleed: number; signIn?: boolean }) {
  const { me, session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { current } = useLeague();
  const module = current ? gameModules[current.gameId] : undefined;
  const core = useLeagueCore(current?.id ?? null);
  const member = !!me && !!core.data?.members.some((m) => m.userId === me.id);
  const { borders, worn } = useBorders(current?.id ?? null);
  const photo = usePhotoActions(current?.id ?? null);
  const [w, setW] = useState<number>(0);
  const tag = useWorn(me?.id);

  const saveName = async (name: string): Promise<string | null> => {
    const { data, error } = await session.client.PUT('/v1/me/name', { body: { name } });
    if (error || !data) return apiMessage(error, "Couldn't change your name.");
    await session.updateMe(data);
    await queryClient.invalidateQueries();
    return null;
  };
  // Your poster and every recap, in one place (owner 2026-12-18): nowhere else.
  const recaps = member && !!(module?.SeasonPoster || module?.SeasonRecap);
  const border = borders.find((b) => b.label === worn);

  return (
    <View style={styles.body} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {me ? (
        <View style={[styles.hero, { marginHorizontal: -bleed }]}>
          <View style={styles.stage}>
            {w > 0 && <Spotlight width={w + bleed * 2} height={STAGE} />}
            <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={photo.change}
              style={({ pressed }) => [styles.faceWrap, pressed && styles.pressed]}>
              <Face userId={me.id} name={me.name} size={FACE} />
              <View style={styles.camera}>
                <Camera size={16} strokeWidth={2} color={colors.onAccent} />
              </View>
            </Pressable>
          </View>
          <NameField userId={me.id} current={me.name} onSave={saveName} />
          {tag && (
            <Pressable onPress={() => router.push('/profile/tags')} hitSlop={8} style={({ pressed }) => [styles.wornTag, pressed && styles.pressed]}>
              <Text fixed style={styles.wornWord} color={INK[tag.rarity]}>{tag.name}</Text>
            </Pressable>
          )}
          {photo.cropper}
        </View>
      ) : (
        <View style={styles.plainHero}>
          <View style={[styles.avatar, styles.guestAvatar]}>
            <CircleUserRound size={44} strokeWidth={1.5} color={colors.textMuted} />
          </View>
          <Text variant="title">Welcome to Arena</Text>
          <Text muted style={styles.center}>
            {signIn ? 'Sign in to record matches; the rest works without one.' : 'Sign in at the bottom of Settings to record matches.'}
          </Text>
          {signIn && (
            <View style={styles.signIn}>
              <Button title="Sign in" onPress={() => router.push('/sign-in')} />
            </View>
          )}
        </View>
      )}

      <View style={styles.card}>
        {me && (
          <>
            {member && (
              <>
                <WearRow icon={Award} title="Tags" wearing={tag?.name} onPress={() => router.push('/profile/tags')}>
                  {tag && <Emblem tag={tag.key} size={32} />}
                </WearRow>
                <WearRow icon={CircleDashed} title="Borders" wearing={border?.label} divider onPress={() => router.push('/profile/borders')}>
                  {border && <BorderSwatch frame={border.frame} size={32} />}
                </WearRow>
              </>
            )}
            {recaps && (
              <Pressable accessibilityRole="button" accessibilityLabel="Recaps, and your poster to share" onPress={() => router.push('/recaps')}
                style={({ pressed }) => [styles.row, member && styles.divider, pressed && styles.rowPressed]}>
                <Clapperboard size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
                <Text style={styles.flex}>Recaps</Text>
                <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              </Pressable>
            )}
            {photo.remove && (
              <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={photo.remove}
                style={({ pressed }) => [styles.row, (member || recaps) && styles.divider, pressed && styles.rowPressed]}>
                <ImageOff size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
                <Text style={styles.flex}>Remove photo</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Change password" onPress={() => router.push('/change-password')}
              style={({ pressed }) => [styles.row, (member || recaps || !!photo.remove) && styles.divider, pressed && styles.rowPressed]}>
              <KeyRound size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text style={styles.flex}>Change password</Text>
              <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
            </Pressable>
          </>
        )}
        <AppearanceRows divider={!!me} />
      </View>
    </View>
  );
}

/** The way to your tags or borders: what you wear now, small, at the row's end. */
function WearRow({ icon: Icon, title, wearing, divider, onPress, children }: { icon: LucideIcon; title: string; wearing?: string; divider?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={wearing ? `${title}, wearing ${wearing}` : title} onPress={onPress}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.rowPressed]}>
      <Icon size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
      <Text style={styles.flex}>{title}</Text>
      {children}
      <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
    </Pressable>
  );
}

/**
 * Your name, big, edited in place (user decision 2026-12-12: no sheet for it): tap it and type, then press
 * done or tap away. It saves when it changed; the rules are the API's (1-40 letters, digits, spaces and
 * .'_-, nobody else may have it). A tick shows it saved; an error shows under it.
 */
function NameField({ userId, current, onSave }: { userId: number; current: string; onSave: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState<string>(current);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<boolean>(false);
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
    <View style={styles.name}>
      {editing ? (
        <SheetTextInput
          autoFocus
          selectTextOnFocus
          value={name}
          onChangeText={(t: string) => {
            setName(t);
            if (error) setError(null);
          }}
          onBlur={() => {
            setEditing(false);
            void commit();
          }}
          submitBehavior="blurAndSubmit"
          maxLength={40}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel="Your name"
          style={[styles.nameText, styles.nameInput]}
        />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Change your name, ${name}`} onPress={() => setEditing(true)}
          style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}>
          <View style={styles.nameSide} />
          <Worn userId={userId} size={42}>
            <Text fixed style={styles.nameText} numberOfLines={1} adjustsFontSizeToFit>
              {name}
            </Text>
          </Worn>
          <View style={styles.nameSide}>
            {state === 'saving' ? (
              <ActivityIndicator size="small" color={colors.textMuted} />
            ) : state === 'saved' ? (
              <Check size={iconSize.sm} strokeWidth={2.25} color={colors.ok} accessibilityLabel="Saved" />
            ) : (
              <Pencil size={16} strokeWidth={iconStroke} color={colors.textMuted} />
            )}
          </View>
        </Pressable>
      )}
      {error && (
        <Text variant="small" color={colors.danger} style={styles.center}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  avatar: { width: 32, height: 32, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  avatarCard: { width: 40, height: 40 },
  guestAvatar: { width: 96, height: 96 },
  initials: { fontFamily: fonts.bold, color: colors.text },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.8 },
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { position: 'absolute', top: 0, left: -10 },
  body: { gap: 32 },
  plainHero: { alignItems: 'center', gap: space.sm, paddingTop: space.section },
  signIn: { alignSelf: 'stretch', marginVertical: space.sm },
  hero: { alignItems: 'center', overflow: 'hidden' },
  stage: { alignSelf: 'stretch', height: STAGE, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 34 },
  faceWrap: { borderRadius: radius.full },
  camera: { position: 'absolute', right: 4, bottom: 4, width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.bg },
  name: { alignSelf: 'stretch', paddingHorizontal: space.edge },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  nameSide: { width: 30, alignItems: 'flex-end' },
  nameText: { flexShrink: 1, fontFamily: fonts.display, fontSize: 44, lineHeight: 46, letterSpacing: 0.5, paddingTop: 4, color: colors.text, textAlign: 'center' },
  nameInput: { minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border, outlineStyle: 'none' } as object,
  wornTag: { marginTop: 2 },
  wornWord: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 0.8 },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowPressed: { backgroundColor: colors.surfaceRaised },
});
