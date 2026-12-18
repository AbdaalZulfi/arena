import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { BorderSwatch, type Frame } from '@/src/core/faces/Face';
import { PhotoCropper } from '@/src/core/faces/PhotoCropper';
import { pickPhoto, uploadPhoto, type Picked } from '@/src/core/faces/photoUpload';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useTitleHolds } from '@/src/core/tournaments/api';
import { colors, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

interface FaceActions {
  /** Opens your photos, then the crop screen. */
  changePhoto: () => void;
  /** null when you have no photo. */
  removePhoto: (() => void) | null;
  /** The border you just tapped, to show on your face at once; undefined: the one you wear. */
  frame: Frame | undefined;
  /** The borders you've earned, to tap; null with fewer than two. */
  borders: ReactNode;
  /** The crop screen; put it anywhere in the screen. */
  cropper: ReactNode;
}

/**
 * Your face's actions (PLAN.md 9.3d), all on the profile itself (owner 2026-12-18: no sheet for them):
 * change or remove your photo, and wear one of the borders you've earned.
 */
export function useFaceActions(leagueId: number | null): FaceActions {
  const { session, me } = useSession();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const core = useLeagueCore(leagueId);
  const holds = useTitleHolds(leagueId);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [tapped, setTapped] = useState<string | null>(null);
  // Said in the crop screen, which covers the page (a toast would be hidden under it).
  const [failed, setFailed] = useState<string | null>(null);

  const member = core.data?.members.find((m) => m.userId === me?.id);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['league'] });

  const changePhoto = async () => {
    try {
      const p = await pickPhoto();
      if (p) setPicked(p);
    } catch {
      toast.show({ message: "Couldn't open your photos." });
    }
  };

  const use = async (square: Parameters<typeof uploadPhoto>[1]) => {
    if (!picked) return;
    setBusy(true);
    setFailed(null);
    try {
      const token = await session.accessToken();
      if (!token) return setFailed('Sign in again to change your photo.');
      const error = await uploadPhoto(picked, square, token);
      if (error) return setFailed(error);
      await refresh();
      setPicked(null);
      toast.show({ message: 'Photo updated' });
    } catch (e) {
      // The reason too, so a phone that still can't save says why.
      setFailed(`Couldn't save your photo: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    const { error, response } = await api.DELETE('/v1/me/photo');
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't remove your photo.") });
    await refresh();
    toast.show({ message: 'Photo removed' });
  };

  // The borders you've earned: last season's champion gold, and every title you hold now.
  const lastEnded = [...(core.data?.seasons ?? [])].filter((s) => s.endedAt).sort((a, b) => (b.endedAt! < a.endedAt! ? -1 : 1))[0];
  const champion = !!me && lastEnded?.championUserId === me.id ? `${lastEnded.name} champion` : null;
  const mine = (holds.data ?? []).filter((h) => h.until == null && h.userId === me?.id && h.frame);
  interface Choice {
    key: string;
    label: string;
    frame: Frame;
    wears: 'champion' | 'title';
    titleId?: number;
  }
  // Every choice is a border you can see (no "Automatic" twin of the one you wear). Until you pick, and
  // when you lose the one you picked, the server puts you in your newest.
  const choices: Choice[] = [
    ...(champion ? [{ key: 'champion', label: champion, frame: { ornament: 'laurel', colour: 'gold', border: 'royal' }, wears: 'champion' as const }] : []),
    ...mine.map((h) => ({ key: `t${h.titleId}`, label: h.title, frame: h.frame!, wears: 'title' as const, titleId: h.titleId })),
  ];
  const worn = choices.find((x) => x.label === member?.frame?.label);
  const now = choices.find((x) => x.key === tapped);
  const on = now ?? worn;

  // Tap one and you wear it: your face changes at once, the server follows.
  const wear = async (x: Choice) => {
    if (leagueId == null || x.key === on?.key) return;
    setTapped(x.key);
    Haptics.selectionAsync().catch(() => undefined);
    const { error, response } = await api.PUT('/v1/leagues/{leagueId}/me/wears', {
      params: { path: { leagueId } },
      body: { wears: x.wears, titleId: x.titleId ?? null },
    });
    if (!response.ok) {
      setTapped(null);
      return toast.show({ message: apiMessage(error, "Couldn't change your border.") });
    }
    await refresh();
  };

  // The rings alone, and one line naming the one you wear: names under each ring got cut short.
  const borders = choices.length > 1 && (
    <View style={styles.borders}>
      <View style={styles.rack} accessibilityRole="radiogroup" accessibilityLabel="Your border">
        {choices.map((x) => (
        <Pressable key={x.key} accessibilityRole="radio" accessibilityLabel={x.label} accessibilityState={{ checked: x.key === on?.key }}
          onPress={() => void wear(x)} style={({ pressed }) => [styles.hook, pressed && styles.pressed]}>
          <View style={x.key !== on?.key && styles.off}>
            <BorderSwatch frame={x.frame} size={SWATCH} />
          </View>
          {x.key === on?.key && (
            <View style={styles.tick}>
              <Check size={11} strokeWidth={3} color={colors.onAccent} />
            </View>
          )}
        </Pressable>
        ))}
      </View>
      {on && <Text variant="small" muted numberOfLines={1}>{on.label}</Text>}
    </View>
  );

  return {
    changePhoto: () => void changePhoto(),
    removePhoto: member?.photo != null ? () => void removePhoto() : null,
    frame: now?.frame,
    borders: borders || null,
    cropper: picked && <PhotoCropper picked={picked} busy={busy} error={failed} onUse={(s) => void use(s)} onCancel={() => { setPicked(null); setFailed(null); }} />,
  };
}

/** A border in the rack. */
const SWATCH = 60;

const styles = StyleSheet.create({
  borders: { alignSelf: 'stretch', alignItems: 'center', gap: space.xs },
  rack: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'center' },
  hook: { width: SWATCH, height: SWATCH },
  off: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  tick: {
    position: 'absolute', top: SWATCH - 20, left: SWATCH - 20, width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
});
