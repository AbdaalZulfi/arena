import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { apiMessage } from '@/src/core/apiError';
import type { Frame } from '@/src/core/faces/Face';
import { PhotoCropper } from '@/src/core/faces/PhotoCropper';
import { pickPhoto, uploadPhoto, type Picked } from '@/src/core/faces/photoUpload';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useTitleHolds } from '@/src/core/tournaments/api';
import { useToast } from '@/src/ui/Toast';

/**
 * Your photo (PLAN.md 9.3d), with no sheet of its own (owner 2026-12-18): tap your face on the profile
 * for a new one (`change`), and Remove photo sits under Account (`remove`; null when you have none).
 * Put `cropper` anywhere in the screen that calls `change`.
 */
export function usePhotoActions(leagueId: number | null): { change: () => void; remove: (() => void) | null; cropper: ReactNode } {
  const { session, me } = useSession();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const core = useLeagueCore(leagueId);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  // Said in the crop screen, which covers the page (a toast would be hidden under it).
  const [failed, setFailed] = useState<string | null>(null);

  const member = core.data?.members.find((m) => m.userId === me?.id);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['league'] });

  const change = async () => {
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
    const { error, response } = await api.DELETE('/v1/me/photo');
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't remove your photo.") });
    await refresh();
    toast.show({ message: 'Photo removed' });
  };

  return {
    change: () => void change(),
    remove: member?.photo != null ? () => void remove() : null,
    cropper: picked && <PhotoCropper picked={picked} busy={busy} error={failed} onUse={(s) => void use(s)} onCancel={() => { setPicked(null); setFailed(null); }} />,
  };
}

/** A border you've earned. */
export interface Border {
  key: string;
  label: string;
  frame: Frame;
  wears: 'champion' | 'title';
  titleId?: number;
}

/**
 * The borders you've earned, laid out on your profile (2027-01-02; a sheet with a list before): tap one and
 * you wear it. `worn`: the name of the one you wear now.
 */
export function useBorders(leagueId: number | null): { borders: Border[]; worn: string | null; wear: (b: Border) => void } {
  const { me } = useSession();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const core = useLeagueCore(leagueId);
  const holds = useTitleHolds(leagueId);

  const member = core.data?.members.find((m) => m.userId === me?.id);
  // The borders you've earned: last season's champion gold, and every title you hold now.
  const lastEnded = [...(core.data?.seasons ?? [])].filter((s) => s.endedAt).sort((a, b) => (b.endedAt! < a.endedAt! ? -1 : 1))[0];
  const champion = !!me && lastEnded?.championUserId === me.id ? `${lastEnded.name} champion` : null;
  const mine = (holds.data ?? []).filter((h) => h.until == null && h.userId === me?.id && h.frame);
  // Every choice is a border you can see (no "Automatic" twin of the one you wear). Until you pick, and
  // when you lose the one you picked, the server puts you in your newest.
  const borders: Border[] = [
    ...(champion ? [{ key: 'champion', label: champion, frame: { ornament: 'laurel', colour: 'gold', border: 'royal' }, wears: 'champion' as const }] : []),
    ...mine.map((h) => ({ key: `t${h.titleId}`, label: h.title, frame: h.frame!, wears: 'title' as const, titleId: h.titleId })),
  ];
  const worn = member?.frame?.label ?? null;

  const wear = async (x: Border) => {
    if (leagueId == null || x.label === worn) return;
    const { error, response } = await api.PUT('/v1/leagues/{leagueId}/me/wears', {
      params: { path: { leagueId } },
      body: { wears: x.wears, titleId: x.titleId ?? null },
    });
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't change your border.") });
    await queryClient.invalidateQueries({ queryKey: ['league'] });
  };

  return { borders, worn, wear: (b) => void wear(b) };
}
