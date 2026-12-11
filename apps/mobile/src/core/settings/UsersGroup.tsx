import type { components } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Copy, Ellipsis, UserPlus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Field } from '@/src/ui/Field';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type AdminUser = components['schemas']['AdminUser'];
type Role = AdminUser['role'];

/** What the sheet shows: one user's actions, the "give a login" form, or a fresh temporary password. */
type View_ =
  | { kind: 'actions'; user: AdminUser }
  | { kind: 'give'; user: AdminUser | null }
  | { kind: 'password'; user: AdminUser; password: string };

const suggestUsername = (name: string) => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 24);

/**
 * Settings › Users (admin, PLAN.md 8.6). Everyone in the app, with or without a login. The user-plus
 * button gives a player a login; the ellipsis opens that user's actions. A temporary password is
 * shown once, with a copy action, and the person sets their own on first sign-in.
 */
export function UsersGroup() {
  const { session, me } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const sheet = useRef<BottomSheetModal>(null);
  const [view, setView] = useState<View_ | null>(null);
  const [username, setUsername] = useState<string>('');
  const [role, setRole] = useState<Role>('PLAYER');
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const { data, error: e } = await session.client.GET('/v1/admin/users');
      if (e || !data) throw new Error('Could not load users');
      return data;
    },
  });

  const open = (next: View_) => {
    setError(null);
    setView(next);
    if (next.kind === 'give') {
      setPick(next.user?.id ?? null);
      setUsername(next.user ? suggestUsername(next.user.name) : '');
      setRole('PLAYER');
    }
    sheet.current?.present();
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });

  /** Runs one admin call with shared busy and error handling; returns its data or null. */
  async function act<T>(call: () => Promise<{ data?: T; error?: unknown; response: Response }>, fallback: string) {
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

  const giveLogin = async () => {
    const target = users.data?.find((u) => u.id === pick);
    if (!target) return setError('Choose who gets the login.');
    if (!username.trim()) return setError('Enter a username.');
    const result = await act(
      () => session.client.POST('/v1/admin/users/{id}/login', { params: { path: { id: target.id } }, body: { username: username.trim(), role } }),
      "Couldn't give the login.",
    );
    if (result) setView({ kind: 'password', user: target, password: result.temporaryPassword });
  };

  const resetPassword = async (user: AdminUser) => {
    const result = await act(
      () => session.client.POST('/v1/admin/users/{id}/reset-password', { params: { path: { id: user.id } } }),
      "Couldn't reset the password.",
    );
    if (result) setView({ kind: 'password', user, password: result.temporaryPassword });
  };

  const update = async (user: AdminUser, body: { role?: Role; disabled?: boolean }, done: string) => {
    const result = await act(
      () => session.client.PATCH('/v1/admin/users/{id}', { params: { path: { id: user.id } }, body }),
      "Couldn't save that change.",
    );
    if (result) {
      toast.show({ message: done });
      sheet.current?.dismiss();
    }
  };

  const signOutEverywhere = async (user: AdminUser) => {
    const result = await act(
      () => session.client.DELETE('/v1/admin/users/{id}/sessions', { params: { path: { id: user.id } } }),
      "Couldn't sign them out.",
    );
    if (result) {
      toast.show({ message: `${user.name} is signed out on every device.` });
      sheet.current?.dismiss();
    }
  };

  const list = users.data ?? [];
  const withoutLogin = list.filter((u) => !u.hasLogin);

  return (
    <>
      <Group
        title="Users"
        action={withoutLogin.length > 0 ? <IconButton icon={UserPlus} label="Give a player a login" onPress={() => open({ kind: 'give', user: null })} /> : undefined}>
        {users.isPending && (
          <Row>
            <Text muted>Loading…</Text>
          </Row>
        )}
        {list.map((u, i) => (
          <Row key={u.id} divider={i > 0}>
            <View style={styles.flex}>
              <Text numberOfLines={1}>
                {u.name}
                {u.id === me?.id ? <Text muted> (you)</Text> : null}
              </Text>
              <Text variant="small" muted numberOfLines={1}>
                {!u.hasLogin
                  ? 'No login'
                  : [`@${u.username}`, u.role === 'ADMIN' ? 'admin' : null, u.disabled ? 'disabled' : null, u.mustChangePassword ? 'temporary password' : null]
                      .filter(Boolean)
                      .join(', ')}
              </Text>
            </View>
            <IconButton icon={Ellipsis} label={`Actions for ${u.name}`} onPress={() => open({ kind: 'actions', user: u })} />
          </Row>
        ))}
      </Group>

      <Sheet ref={sheet} title={view?.kind === 'give' ? 'Give a login' : (view?.user?.name ?? 'User')} onDismiss={() => setView(null)}>
        {view?.kind === 'actions' && (
          <View style={styles.actions}>
            {!view.user.hasLogin ? (
              <Action label="Give a login" onPress={() => open({ kind: 'give', user: view.user })} />
            ) : (
              <>
                <Action label="Reset password" hint="Gives them a new temporary password." onPress={() => resetPassword(view.user)} />
                <Action
                  label={view.user.role === 'ADMIN' ? 'Make a player' : 'Make an admin'}
                  onPress={() =>
                    update(view.user, { role: view.user.role === 'ADMIN' ? 'PLAYER' : 'ADMIN' }, `${view.user.name} is now ${view.user.role === 'ADMIN' ? 'a player' : 'an admin'}.`)
                  }
                />
                <Action
                  label={view.user.disabled ? 'Turn the login back on' : 'Turn the login off'}
                  hint={view.user.disabled ? undefined : 'They can no longer sign in. Their matches stay.'}
                  danger={!view.user.disabled}
                  onPress={() =>
                    update(view.user, { disabled: !view.user.disabled }, view.user.disabled ? `${view.user.name} can sign in again.` : `${view.user.name}'s login is off.`)
                  }
                />
                <Action
                  label="Sign out everywhere"
                  hint={`${view.user.activeSessions} ${view.user.activeSessions === 1 ? 'device' : 'devices'} signed in.`}
                  onPress={() => signOutEverywhere(view.user)}
                />
              </>
            )}
          </View>
        )}

        {view?.kind === 'give' && (
          <>
            <Text variant="label" muted>
              Who
            </Text>
            <View style={styles.chips}>
              {withoutLogin.map((u) => (
                <Chip
                  key={u.id}
                  label={u.name}
                  on={pick === u.id}
                  onPress={() => {
                    setPick(u.id);
                    setUsername(suggestUsername(u.name));
                  }}
                />
              ))}
            </View>
            <Field inSheet label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="rauf" />
            <Text variant="label" muted>
              Role
            </Text>
            <View style={styles.chips}>
              <Chip label="Player" on={role === 'PLAYER'} onPress={() => setRole('PLAYER')} />
              <Chip label="Admin" on={role === 'ADMIN'} onPress={() => setRole('ADMIN')} />
            </View>
            <Button title="Give login" onPress={giveLogin} busy={busy} />
          </>
        )}

        {view?.kind === 'password' && (
          <>
            <Text muted>Temporary password for {view.user.name}. It's shown only now; they choose their own when they first sign in.</Text>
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
            <Button title="Done" kind="quiet" onPress={() => sheet.current?.dismiss()} />
          </>
        )}

        {error && <Text color={colors.danger}>{error}</Text>}
        {busy && view?.kind === 'actions' && <Text muted>Working…</Text>}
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
  actions: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  action: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.bg },
  pressed: { backgroundColor: colors.surfaceRaised },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  password: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  passwordText: { flex: 1, fontFamily: fonts.bold, fontSize: 22, letterSpacing: 1 },
});
