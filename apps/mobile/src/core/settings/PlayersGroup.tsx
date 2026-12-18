import type { components } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Copy, Ellipsis, Plus, RotateCcw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { PhotoCropper } from '@/src/core/faces/PhotoCropper';
import { pickPhoto, uploadPhoto, type Picked, type Square } from '@/src/core/faces/photoUpload';
import { useSession } from '@/src/core/session/SessionProvider';
import { inviteMessage } from '@/src/core/session/invite';
import { NameSheet } from '@/src/core/settings/NameSheet';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useScaled } from '@/src/theme/scale';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Field } from '@/src/ui/Field';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { SheetTextInput } from '@/src/ui/SheetTextInput';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type AdminUser = components['schemas']['AdminUser'];
type Member = components['schemas']['MemberDto'];
type Role = AdminUser['role'];

interface Person {
  member: Member;
  user: AdminUser | undefined;
}

type SheetView =
  | { kind: 'actions'; person: Person }
  | { kind: 'login'; person: Person }
  | { kind: 'password'; name: string; username: string; password: string };

const suggestUsername = (name: string) => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 24);

/** "Can sign in as @rauf, admin" / "No login yet" / "Sign-in turned off". */
function status(user: AdminUser | undefined): string {
  if (!user?.hasLogin) return 'No login yet';
  if (user.disabled) return `Sign-in turned off (@${user.username})`;
  return [`Can sign in as @${user.username}`, user.role === 'ADMIN' ? 'admin' : null, user.mustChangePassword ? 'temporary password' : null]
    .filter(Boolean)
    .join(', ');
}

/**
 * Settings › Players (admin, PLAN.md 8.6): the people in this league, one row each, and everything
 * about them in one ⋯ menu: let them sign in, reset password, make admin, turn sign-in off, sign
 * out everywhere, remove from the league. Every action applies at once. Adding a name creates the
 * person and puts them in the league; their chart colour follows the order they joined.
 */
export function PlayersGroup({ leagueId }: { leagueId: number }) {
  const { session, me } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const league = useLeagueCore(leagueId);
  const renameSheet = useRef<BottomSheetModal>(null);
  const [renaming, setRenaming] = useState<Person | null>(null);
  const rename = async (name: string): Promise<string | null> => {
    if (!renaming) return null;
    const old = renaming.member.name;
    const { error } = await session.client.PATCH('/v1/admin/users/{id}', {
      params: { path: { id: renaming.member.userId } },
      body: { name },
    });
    if (error) return apiMessage(error, "Couldn't rename them.");
    await queryClient.invalidateQueries();
    toast.show({ message: `${old} is now ${name}.` });
    return null;
  };
  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const { data, error } = await session.client.GET('/v1/admin/users');
      if (error || !data) throw new Error('Could not load users');
      return data;
    },
  });
  const sheet = useRef<BottomSheetModal>(null);
  const [view, setView] = useState<SheetView | null>(null);
  const [newName, setNewName] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [role, setRole] = useState<Role>('PLAYER');
  const [busy, setBusy] = useState<boolean>(false);
  const [photoFor, setPhotoFor] = useState<{ person: Person; picked: Picked } | null>(null);
  const [photoBusy, setPhotoBusy] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const inputSize = useScaled(15);

  const members = [...(league.data?.members ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const people: Person[] = members.map((m) => ({ member: m, user: users.data?.find((u) => u.id === m.userId) }));
  const active = people.filter((p) => p.member.active);
  const removed = people.filter((p) => !p.member.active);

  const refresh = () => queryClient.invalidateQueries();

  const open = (next: SheetView) => {
    setError(null);
    setView(next);
    if (next.kind === 'login') {
      setUsername(suggestUsername(next.person.member.name));
      setRole('PLAYER');
    }
    sheet.current?.present();
  };

  /** Saves the league's member list with one change applied (PUT replaces the whole list). */
  const saveMembers = async (change: (list: { userId: number | null; name: string; active: boolean }[]) => typeof list, fallback: string) => {
    const list = change(members.map((m) => ({ userId: m.userId as number | null, name: m.name, active: m.active })));
    const body = list.map((m, i) => ({ ...m, sortOrder: i }));
    const { error: e, response } = await session.client.PUT('/v1/leagues/{leagueId}/members', { params: { path: { leagueId } }, body });
    if (!response.ok) {
      setRowError(apiMessage(e, fallback));
      return false;
    }
    setRowError(null);
    await refresh();
    return true;
  };

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    const existing = members.find((m) => m.name.toLowerCase() === name.toLowerCase());
    if (existing?.active) return setRowError(`${existing.name} is already in the league.`);
    const ok = await saveMembers(
      (list) => (existing ? list.map((m) => (m.userId === existing.userId ? { ...m, active: true } : m)) : [...list, { userId: null, name, active: true }]),
      "Couldn't add that player.",
    );
    if (ok) {
      setNewName('');
      toast.show({ message: `${existing?.name ?? name} is in the league.` });
    }
  };

  const setActive = async (person: Person, on: boolean) => {
    const ok = await saveMembers(
      (list) => list.map((m) => (m.userId === person.member.userId ? { ...m, active: on } : m)),
      on ? "Couldn't bring them back." : "Couldn't remove them.",
    );
    if (ok) {
      sheet.current?.dismiss();
      toast.show({ message: on ? `${person.member.name} is back in the league.` : `${person.member.name} is out of the league. Their old matches stay.` });
    }
  };

  /** Runs one admin call with shared busy and error handling; returns its data, or null on failure. */
  async function act<T>(call: () => Promise<{ data?: T; error?: unknown; response: Response }>, fallback: string): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const { data, error: e, response } = await call();
      if (!response.ok) {
        setError(apiMessage(e, fallback));
        return null;
      }
      await refresh();
      return (data ?? ({} as T)) as T;
    } catch {
      setError("Couldn't reach the server. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const giveLogin = async (person: Person) => {
    if (!username.trim()) return setError('Enter a username.');
    const result = await act(
      () =>
        session.client.POST('/v1/admin/users/{id}/login', {
          params: { path: { id: person.member.userId } },
          body: { username: username.trim(), role },
        }),
      "Couldn't set up their sign-in.",
    );
    if (result) setView({ kind: 'password', name: person.member.name, username: username.trim(), password: result.temporaryPassword });
  };

  // A photo for a player without a login: the admin picks, crops and uploads it for them.
  const pickFor = async (person: Person) => {
    sheet.current?.dismiss();
    try {
      const picked = await pickPhoto();
      if (picked) setPhotoFor({ person, picked });
    } catch {
      toast.show({ message: "Couldn't open your photos." });
    }
  };
  const useFor = async (square: Square) => {
    if (!photoFor) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const token = await session.accessToken();
      if (!token) return setPhotoError('Sign in again to change a photo.');
      const err = await uploadPhoto(photoFor.picked, square, token, photoFor.person.member.userId);
      if (err) return setPhotoError(err);
      await refresh();
      toast.show({ message: `${photoFor.person.member.name}'s photo is set.` });
      setPhotoFor(null);
    } catch (e) {
      setPhotoError(`Couldn't save the photo: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setPhotoBusy(false);
    }
  };
  const removePhoto = async (person: Person) => {
    sheet.current?.dismiss();
    const { error, response } = await session.client.DELETE('/v1/admin/users/{userId}/photo', { params: { path: { userId: person.member.userId } } });
    if (!response.ok) return toast.show({ message: apiMessage(error, "Couldn't remove the photo.") });
    await refresh();
  };

  const resetPassword = async (person: Person) => {
    const result = await act(
      () => session.client.POST('/v1/admin/users/{id}/reset-password', { params: { path: { id: person.member.userId } } }),
      "Couldn't reset the password.",
    );
    if (result) setView({ kind: 'password', name: person.member.name, username: person.user?.username ?? '', password: result.temporaryPassword });
  };

  // The invite: native share sheet on phones (WhatsApp and the rest), the browser's share sheet
  // where there is one, otherwise the message is copied.
  const shareInvite = async (v: { name: string; username: string; password: string }) => {
    const message = inviteMessage(v.name, league.data?.league.name, v.username, v.password);
    try {
      if (Platform.OS === 'web' && !(globalThis.navigator as { share?: unknown } | undefined)?.share) throw new Error('no web share');
      await Share.share({ message });
    } catch {
      await Clipboard.setStringAsync(message);
      toast.show({ message: 'Invite copied. Paste it in a chat.' });
    }
  };

  const update = async (person: Person, body: { role?: Role; disabled?: boolean }, done: string) => {
    const result = await act(
      () => session.client.PATCH('/v1/admin/users/{id}', { params: { path: { id: person.member.userId } }, body }),
      "Couldn't save that change.",
    );
    if (result) {
      sheet.current?.dismiss();
      toast.show({ message: done });
    }
  };

  const signOutEverywhere = async (person: Person) => {
    const result = await act(
      () => session.client.DELETE('/v1/admin/users/{id}/sessions', { params: { path: { id: person.member.userId } } }),
      "Couldn't sign them out.",
    );
    if (result) {
      sheet.current?.dismiss();
      toast.show({ message: `${person.member.name} is signed out on every device.` });
    }
  };

  const title = view?.kind === 'password' ? view.name : view ? view.person.member.name : 'Player';

  return (
    <>
      <Group inSheet help="Removing someone keeps their old matches.">
        {active.map((p, i) => (
          <Row key={p.member.userId} divider={i > 0}>
            <View style={styles.flex}>
              <Text numberOfLines={1}>
                {p.member.name}
                {p.member.userId === me?.id ? <Text muted> (you)</Text> : null}
              </Text>
              <Text variant="small" muted numberOfLines={1}>
                {users.isPending ? ' ' : status(p.user)}
              </Text>
            </View>
            <IconButton icon={Ellipsis} label={`Actions for ${p.member.name}`} onPress={() => open({ kind: 'actions', person: p })} />
          </Row>
        ))}
        {removed.map((p) => (
          <Row key={p.member.userId} divider>
            <Text muted style={styles.flex} numberOfLines={1}>
              {p.member.name} (removed)
            </Text>
            <IconButton icon={RotateCcw} label={`Bring ${p.member.name} back`} color={colors.textMuted} onPress={() => setActive(p, true)} />
          </Row>
        ))}
        <Row divider={people.length > 0}>
          <SheetTextInput
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={add}
            placeholder="Add a player"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="New player's name"
            returnKeyType="done"
            style={[styles.input, { fontSize: inputSize }]}
          />
          <IconButton icon={Plus} label="Add player" onPress={add} />
        </Row>
        {rowError && (
          <Row divider>
            <Text color={colors.danger}>{rowError}</Text>
          </Row>
        )}
      </Group>

      <NameSheet
        ref={renameSheet}
        title={`Rename ${renaming?.member.name ?? ''}`}
        current={renaming?.member.name ?? ''}
        onSave={rename}
        stack="push"
      />
      {photoFor && <PhotoCropper picked={photoFor.picked} busy={photoBusy} error={photoError} onUse={(sq) => void useFor(sq)} onCancel={() => { setPhotoFor(null); setPhotoError(null); }} />}
      <Sheet ref={sheet} title={title} stack="push" onDismiss={() => setView(null)}>
        {view?.kind === 'actions' && (
          <>
            <Text muted>{status(view.person.user)}</Text>
            <View style={styles.actions}>
              <Action
                label="Rename"
                hint="Changes the name everyone sees."
                onPress={() => {
                  const person = view.person;
                  sheet.current?.dismiss();
                  setRenaming(person);
                  renameSheet.current?.present();
                }}
              />
              {!view.person.user?.hasLogin ? (
                <>
                  <Action label={`Let ${view.person.member.name} sign in`} hint="Gives them a username and a temporary password." onPress={() => open({ kind: 'login', person: view.person })} />
                  {/* Without a login they can't set their own photo (PLAN.md 9.3d). */}
                  <Action label={view.person.member.photo != null ? 'Change their photo' : 'Add a photo'} onPress={() => void pickFor(view.person)} />
                  {view.person.member.photo != null && <Action label="Remove their photo" onPress={() => void removePhoto(view.person)} />}
                </>
              ) : (
                <>
                  <Action label="Reset password" hint="Gives them a new temporary password." onPress={() => resetPassword(view.person)} />
                  <Action
                    label={view.person.user.role === 'ADMIN' ? 'Make a player' : 'Make an admin'}
                    onPress={() =>
                      update(
                        view.person,
                        { role: view.person.user!.role === 'ADMIN' ? 'PLAYER' : 'ADMIN' },
                        `${view.person.member.name} is now ${view.person.user!.role === 'ADMIN' ? 'a player' : 'an admin'}.`,
                      )
                    }
                  />
                  <Action
                    label={view.person.user.disabled ? 'Turn sign-in back on' : 'Turn sign-in off'}
                    hint={view.person.user.disabled ? undefined : 'They can no longer sign in. Their matches stay.'}
                    onPress={() =>
                      update(
                        view.person,
                        { disabled: !view.person.user!.disabled },
                        view.person.user!.disabled ? `${view.person.member.name} can sign in again.` : `${view.person.member.name} can no longer sign in.`,
                      )
                    }
                  />
                  <Action
                    label="Sign out everywhere"
                    hint={`${view.person.user.activeSessions} ${view.person.user.activeSessions === 1 ? 'device' : 'devices'} signed in.`}
                    onPress={() => signOutEverywhere(view.person)}
                  />
                </>
              )}
              <Action label="Remove from the league" hint="Their old matches stay. You can bring them back." danger onPress={() => setActive(view.person, false)} />
            </View>
            {busy && <Text muted>Working…</Text>}
          </>
        )}

        {view?.kind === 'login' && (
          <>
            <Field inSheet label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="rauf" />
            <Text variant="label" muted>
              Role
            </Text>
            <View style={styles.chips}>
              <Chip label="Player" on={role === 'PLAYER'} onPress={() => setRole('PLAYER')} />
              <Chip label="Admin" on={role === 'ADMIN'} onPress={() => setRole('ADMIN')} />
            </View>
            <Button title="Give login" onPress={() => giveLogin(view.person)} busy={busy} />
          </>
        )}

        {view?.kind === 'password' && (
          <>
            <Text muted>Temporary password, shown once.</Text>
            <View style={styles.password}>
              <Text selectable style={styles.passwordText}>
                {view.password}
              </Text>
              <IconButton
                icon={Copy}
                label="Copy the password"
                onPress={async () => {
                  await Clipboard.setStringAsync(view.password);
                  toast.show({ message: 'Password copied.' });
                }}
              />
            </View>
            <Button title="Share" onPress={() => shareInvite(view)} />
            <Button title="Done" kind="quiet" onPress={() => sheet.current?.dismiss()} />
          </>
        )}

        {error && <Text color={colors.danger}>{error}</Text>}
      </Sheet>
    </>
  );
}

function Action({ label, hint, danger, onPress }: { label: string; hint?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Text color={danger ? colors.danger : colors.text}>{label}</Text>
      {hint && (
        <Text variant="small" muted>
          {hint}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  input: { flex: 1, minHeight: 44, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
  actions: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  action: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.bg },
  pressed: { backgroundColor: colors.surfaceRaised },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  password: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  passwordText: { flex: 1, fontFamily: fonts.bold, fontSize: 22, letterSpacing: 1 },
});
