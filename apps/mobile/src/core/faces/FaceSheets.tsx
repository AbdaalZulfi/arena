import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Crown, ImagePlus, Trash2 } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { PhotoCropper } from '@/src/core/faces/PhotoCropper';
import { TitleFrame } from '@/src/core/faces/TitleFrame';
import { pickPhoto, uploadPhoto, type Picked } from '@/src/core/faces/photoUpload';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useTitleHolds } from '@/src/core/tournaments/api';
import { colors, iconSize, iconStroke } from '@/src/theme/tokens';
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

  // What you can wear: last season's champion gold, and every title you hold now.
  const lastEnded = [...(core.data?.seasons ?? [])].filter((s) => s.endedAt).sort((a, b) => (b.endedAt! < a.endedAt! ? -1 : 1))[0];
  const champion = !!me && lastEnded?.championUserId === me.id ? `${lastEnded.name} champion` : null;
  const mine = (holds.data ?? []).filter((h) => h.until == null && h.userId === me?.id && h.frame);
  const shown = member?.frame?.label ?? null;

  const option = (key: string, label: string, preview: ReactNode, selected: boolean, onPress: () => void, divider: boolean) => (
    <Row key={key} divider={divider} label={label} onPress={onPress}>
      <View style={styles.preview}>{preview}</View>
      <Text style={styles.flex} numberOfLines={1}>{label}</Text>
      {selected && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
    </Row>
  );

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
            <Row divider label="Change title" onPress={() => { actions.current?.dismiss(); wearSheet.current?.present(); }}>
              <Crown size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
              <Text style={styles.flex}>Change title</Text>
              <Text muted numberOfLines={1}>{shown ?? 'None'}</Text>
            </Row>
          )}
        </Group>
      </Sheet>
      <Sheet ref={wearSheet} title="Wear a title" stack="push">
        <Group inSheet>
          {option('auto', 'Automatic', null, false, () => void wear('auto'), false)}
          {champion && option('champion', champion, <TitleFrame ornament="laurel" colour="gold" size={40} />, shown === champion, () => void wear('champion'), true)}
          {mine.map((h) =>
            option(`t${h.titleId}`, h.title, <TitleFrame ornament={h.frame!.ornament} colour={h.frame!.colour} size={40} />, shown === h.title,
              () => void wear('title', h.titleId), true),
          )}
        </Group>
      </Sheet>
      {picked && <PhotoCropper picked={picked} busy={busy} error={failed} onUse={(s) => void use(s)} onCancel={() => { setPicked(null); setFailed(null); }} />}
    </>
  );

  return { open: () => actions.current?.present(), sheets };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  preview: { width: 40, height: 40 },
});

