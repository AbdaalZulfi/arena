import { SessionError } from '@arena/shared';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { invitePassword } from '@/src/core/session/invite';
import { useSession } from '@/src/core/session/SessionProvider';
import { AuthFrame } from '@/src/core/settings/AuthFrame';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Field } from '@/src/ui/Field';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/**
 * Change password. Forced (no back button) right after the first sign-in with a temporary
 * password; otherwise reachable from Settings (PLAN.md 7).
 */
export default function ChangePasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, me } = useSession();
  const forced = !!me?.mustChangePassword;
  // From an invite link: the temporary password is already known, so don't ask for it.
  const [fromInvite] = useState<boolean>(() => forced && !!invitePassword.peek());
  const [current, setCurrent] = useState<string>(() => (forced ? (invitePassword.peek() ?? '') : ''));
  const [next, setNext] = useState<string>('');
  const [repeat, setRepeat] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const mismatch = repeat.length > 0 && repeat !== next;
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await session.changePassword(current, next);
      invitePassword.set(null);
      router.replace('/');
    } catch (e) {
      setError(e instanceof SessionError ? e.message : "Couldn't reach Arena. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <KeyboardAvoidingView
        style={[styles.root, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.top}>
          {!forced && <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />}
        </View>
        <View style={styles.body}>
          <Text variant="title">{forced ? 'Choose a new password' : 'Change password'}</Text>
          {forced && (
            <Text muted>{fromInvite ? `Welcome, ${me?.name ?? ''}!` : 'Replace your temporary password.'}</Text>
          )}
          {!fromInvite && <Field label={forced ? 'Temporary password' : 'Current password'} secret value={current} onChangeText={setCurrent} />}
          <Field label="New password (10+ characters)" secret value={next} onChangeText={setNext} autoComplete="new-password" />
          <Field label="Repeat new password" secret value={repeat} onChangeText={setRepeat} autoComplete="new-password" />
          {mismatch && <Text color={colors.danger}>The new passwords don't match.</Text>}
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button
            title="Done"
            onPress={submit}
            busy={busy}
            disabled={!current || next.length < 10 || next !== repeat}
          />
        </View>
      </KeyboardAvoidingView>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge },
  top: { minHeight: space.touch, alignItems: 'flex-start' },
  body: { flex: 1, justifyContent: 'center', gap: space.lg },
});
