import { SessionError } from '@arena/shared';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import { AuthFrame, useAuthLogo } from '@/src/core/settings/AuthFrame';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Field } from '@/src/ui/Field';
import { IconButton } from '@/src/ui/IconButton';
import { Mark } from '@/src/ui/Mark';
import { Text } from '@/src/ui/Text';

/** Sign in (PLAN.md 7). No sign-up: the admin creates logins. */
export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  // Big screens show the logo big beside the form.
  const { framed, under } = useAuthLogo();

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await session.signIn(username, password);
      // A temporary password: the root layout redirects to the password screen itself.
      if (me.mustChangePassword) return;
      if (router.canGoBack()) router.back();
      else router.replace('/');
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
          <IconButton icon={X} label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
        <View style={[styles.body, under && styles.bodyUnder]}>
          {!framed && <Mark size={40} />}
          <Text variant="title">Sign in</Text>
          <Field
            label="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
          />
          <Field
            label="Password"
            secret
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={submit}
          />
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title="Sign in" onPress={submit} busy={busy} disabled={!username || !password} />
          <Text variant="label" muted>
            Ask the admin for an account.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge },
  top: { alignItems: 'flex-start' },
  body: { flex: 1, justifyContent: 'center', gap: space.lg },
  bodyUnder: { justifyContent: 'flex-start', paddingTop: space.lg },
});
