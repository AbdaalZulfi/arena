import { SessionError } from '@arena/shared';
import { useLinkingURL } from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { invitePassword, readInvite } from '@/src/core/session/invite';
import { useSession } from '@/src/core/session/SessionProvider';
import { AuthFrame, useAuthLogo } from '@/src/core/settings/AuthFrame';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Mark } from '@/src/ui/Mark';
import { Text } from '@/src/ui/Text';

/**
 * The invite link's landing screen (PLAN.md 7): signs in with the username and temporary password
 * from the link, then the shell sends the player to "Choose your password" (with the temporary
 * password already filled in). Works in the browser and, once Android App Links are verified, in
 * the app. The fragment is wiped from the address bar straight away.
 */
export default function WelcomeScreen() {
  const router = useRouter();
  const { session } = useSession();
  const url = useLinkingURL();
  const started = useRef<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  // Big screens show the logo big beside the page.
  const { framed } = useAuthLogo();

  useEffect(() => {
    if (started.current) return;
    const href = Platform.OS === 'web' ? globalThis.location?.href : url;
    if (!href) return;
    started.current = true;
    const invite = readInvite(href);
    if (Platform.OS === 'web') globalThis.history?.replaceState(null, '', '/welcome');
    if (!invite) {
      setError("This link isn't complete. Ask the admin to share it again.");
      return;
    }
    invitePassword.set(invite.password);
    session
      .signIn(invite.username, invite.password)
      .then((me) => {
        if (!me.mustChangePassword) {
          invitePassword.set(null);
          router.replace('/');
        }
        // Otherwise the shell redirects to /change-password.
      })
      .catch((e: unknown) => {
        invitePassword.set(null);
        setError(
          e instanceof SessionError
            ? 'This link has already been used or has expired. Ask the admin for a new one, or sign in.'
            : "Couldn't reach Arena. Check your connection and open the link again.",
        );
      });
  }, [url, session, router]);

  return (
    <AuthFrame>
      <View style={styles.root}>
        {!framed && <Mark size={56} />}
        <Text variant="title">Welcome to Arena</Text>
        {error ? (
          <>
            <Text muted style={styles.center}>
              {error}
            </Text>
            <Button title="Sign in" onPress={() => router.replace('/sign-in')} />
          </>
        ) : (
          <>
            <Text muted>Signing you in…</Text>
            <ActivityIndicator color={colors.textMuted} />
          </>
        )}
      </View>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.edge, backgroundColor: colors.bg },
  center: { textAlign: 'center' },
});
