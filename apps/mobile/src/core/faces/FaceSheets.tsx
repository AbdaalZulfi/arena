import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Crown, ImagePlus, Trash2 } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { Face } from '@/src/core/faces/Face';
import { PhotoCropper } from '@/src/core/faces/PhotoCropper';
import { pickPhoto, uploadPhoto, type Picked } from '@/src/core/faces/photoUpload';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useTitleHolds } from '@/src/core/tournaments/api';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/**
 * Your face's actions (PLAN.md 9.3d): change or remove your photo, and pick the title you wear (its
 * frame goes around your face). open() shows them; put `sheets` anywhere in the screen.
 */
export function useFaceActions(leagueId: number | null): { open: () => void; sheets: ReactNode } {
  const { session, me } = useSession();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const core = useLeagueCore(leagueId);
  const holds = useTitleHolds(leagueId);
  const actions = useRef<BottomSheetModal>(null);
  const wearSheet = useRef<BottomSheetModal>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [tryKey, setTryKey] = useState<string | null>(null);
  // Said in the crop screen, which covers the page (a toast would be hidden under it).
  const [failed, setFailed] = useState<string | null>(null);

  const member = core.data?.members.find((m) => m.userId === me?.id);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['league'] });

  const choose = async () => {
    actions.current?.dismiss();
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

  const remove = async () => {
    actions.current?.dismiss();
    const { error, response } = await api.DELETE('/v1/me/photo');
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't remove your photo.") });
    await refresh();
    toast.show({ message: 'Photo removed' });
  };

  const wear = async (wears: 'auto' | 'champion' | 'title', titleId?: number) => {
    if (leagueId == null) return;
    wearSheet.current?.dismiss();
    const { error, response } = await api.PUT('/v1/leagues/{leagueId}/me/wears', {
      params: { path: { leagueId } },
      body: { wears, titleId: titleId ?? null },
    });
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't change your title.") });
    await refresh();
  };

  // The borders you've earned: last season's champion gold, and every title you hold now.
  const lastEnded = [...(core.data?.seasons ?? [])].filter((s) => s.endedAt).sort((a, b) => (b.endedAt! < a.endedAt! ? -1 : 1))[0];
  const champion = !!me && lastEnded?.championUserId === me.id ? `${lastEnded.name} champion` : null;
  const mine = (holds.data ?? []).filter((h) => h.until == null && h.userId === me?.id && h.frame);
  const shown = member?.frame?.label ?? null;
  interface Choice {
    key: string;
    label: string;
    border: string | null;
    wears: 'auto' | 'champion' | 'title';
    titleId?: number;
  }
  const choices: Choice[] = [
    { key: 'auto', label: 'Automatic', border: member?.frame?.border ?? null, wears: 'auto' },
    ...(champion ? [{ key: 'champion', label: champion, border: 'royal', wears: 'champion' as const }] : []),
    ...mine.map((h) => ({ key: `t${h.titleId}`, label: h.title, border: h.frame!.border ?? null, wears: 'title' as const, titleId: h.titleId })),
  ];
  // Trying one on: the big preview shows it; Wear keeps it.
  const worn = choices.find((x) => x.key !== 'auto' && x.label === shown) ?? choices[0]!;
  const trying = choices.find((x) => x.key === tryKey) ?? worn;

  const sheets = (
    <>
      <Sheet ref={actions} title="Your face" stack="push">
        <Group inSheet>
          <Row label="Change photo" onPress={() => void choose()}>
            <ImagePlus size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
            <Text style={styles.flex}>{member?.photo ? 'Change photo' : 'Add a photo'}</Text>
          </Row>
          {member?.photo != null && (
            <Row divider label="Remove photo" onPress={() => void remove()}>
              <Trash2 size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
              <Text style={styles.flex}>Remove photo</Text>
            </Row>
          )}
          {(mine.length > 0 || champion) && (
            <Row divider label="Change border" onPress={() => { actions.current?.dismiss(); setTryKey(null); wearSheet.current?.present(); }}>
              <Crown size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
              <Text style={styles.flex}>Change border</Text>
              <Text muted numberOfLines={1}>{shown ?? 'None'}</Text>
            </Row>
          )}
        </Group>
      </Sheet>
      {/* Change border (owner 2026-12-18): your face in each border you've earned; tap one to try it on, then Wear. */}
      <Sheet ref={wearSheet} title="Change border" stack="push">
        {me && (
          <>
            <View style={styles.trying}>
              <Face key={trying.key} userId={me.id} name={me.name} size={200} border={trying.border} />
              <Text variant="subheading" numberOfLines={1}>{trying.label}</Text>
            </View>
            <View style={styles.grid}>
              {choices.map((x) => (
                <Pressable key={x.key} accessibilityRole="radio" accessibilityLabel={x.label} accessibilityState={{ checked: x.key === trying.key }}
                  onPress={() => setTryKey(x.key)} style={({ pressed }) => [styles.tile, x.key === trying.key && styles.tileOn, pressed && styles.pressed]}>
                  <Face userId={me.id} name={me.name} size={84} border={x.border} still />
                  <Text variant="small" muted numberOfLines={1}>{x.label}</Text>
                  {x.key === worn.key && (
                    <View style={styles.tick}>
                      <Check size={12} strokeWidth={3} color={colors.bg} />
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
            <Button title="Wear" disabled={trying.key === worn.key} onPress={() => void wear(trying.wears, trying.titleId)} />
          </>
        )}
      </Sheet>
      {picked && <PhotoCropper picked={picked} busy={busy} error={failed} onUse={(s) => void use(s)} onCancel={() => { setPicked(null); setFailed(null); }} />}
    </>
  );

  return { open: () => actions.current?.present(), sheets };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  trying: { alignItems: 'center', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  tile: { width: 104, alignItems: 'center', gap: 4, paddingVertical: space.sm, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  tileOn: { borderColor: colors.text },
  pressed: { opacity: 0.8 },
  tick: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
});

