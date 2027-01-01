import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Updates from 'expo-updates';
import { Box, Dice5, Dices, Download } from 'lucide-react-native';
import { useEffect, useState, type RefObject } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useQueryClient } from '@tanstack/react-query';

import { apiMessage } from '@/src/core/apiError';
import { WEB_URL } from '@/src/core/config';
import { showDice, warmDice } from '@/src/core/dice/host';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useAndroidRelease } from '@/src/core/shell/appRelease';
import type { AppVersionInfo } from '@/src/core/shell/useAppUpdates';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

// The web app offers the Android download, except on iPhones and iPads (no APKs there).
const offerApk = Platform.OS === 'web' && !/iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? '');

type Check = 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'failed';

const published = (d: Date) =>
  `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })}`;

/**
 * Settings › About › Version (user decision 2026-12-12): the row shows only "1.0.0"; this sheet has
 * the details. "© Moonton" sits at the right of the title (user decisions 2026-12-12). On tablets and
 * desktops the same details open in Settings' pane (VersionDetails).
 */
export function VersionSheet({ sheetRef, info }: { sheetRef: RefObject<BottomSheetModal | null>; info: AppVersionInfo }) {
  return (
    <Sheet ref={sheetRef} title={`Arena ${info.version}`} closable={false} actions={<MoontonCredit />}>
      <VersionDetails info={info} />
    </Sheet>
  );
}

/** "© Moonton", at the right of the version's title. */
export function MoontonCredit() {
  return (
    <Text variant="label" muted style={styles.credit}>
      © Moonton
    </Text>
  );
}

/**
 * Which update is running (a plain number, not Expo's id), when it was published, and Check for
 * updates, which downloads a newer one and offers Restart. On the web it also offers the Android app.
 * A sheet's content is dropped when it closes, so a check starts over the next time.
 */
export function VersionDetails({ info, onLeave }: { info: AppVersionInfo; onLeave?: () => void }) {
  const [check, setCheck] = useState<Check>('idle');
  const api = useApi();
  const queryClient = useQueryClient();
  const { me } = useSession();
  const release = useAndroidRelease();
  const [announce, setAnnounce] = useState<'idle' | 'busy' | 'done' | string>('idle');
  // A new APK the admin has installed but not announced: they tell everyone from here (PLAN.md 3.10).
  const canAnnounce = me?.role === 'ADMIN' && !!release.data && !release.data.known;
  // TEMPORARY (owner 2026-12-30): the admin can throw the Lucky Lives dice from here, to check the 3D roll
  // on a newly installed app before announcing it. Three fair dice; nothing is saved. Take it out once
  // the roll has been seen working on the phones.
  const isAdmin = me?.role === 'ADMIN';
  useEffect(() => {
    // Got ready while the sheet is open, so the dice open at once.
    if (isAdmin) warmDice();
  }, [isAdmin]);
  const announceIt = async () => {
    if (!release.data) return;
    setAnnounce('busy');
    const r = await api.POST('/v1/admin/app/android', { body: { runtimeVersion: release.data.runtime } });
    if (!r.response.ok) return setAnnounce(apiMessage(r.error, "Couldn't announce it."));
    setAnnounce('done');
    void queryClient.invalidateQueries({ queryKey: ['app', 'android'] });
  };
  const canCheck = info.source !== 'web' && Updates.isEnabled && !__DEV__;

  const run = async () => {
    setCheck('checking');
    try {
      const found = await Updates.checkForUpdateAsync();
      if (!found.isAvailable) return setCheck('current');
      setCheck('downloading');
      const fetched = await Updates.fetchUpdateAsync();
      setCheck(fetched.isNew ? 'ready' : 'current');
    } catch {
      setCheck('failed');
    }
  };

  const update =
    info.source === 'web'
      ? 'Website'
      : info.source === 'built-in'
        ? 'Built in'
        : info.number
          ? `Update ${info.number}`
          : 'Update';

  return (
    <>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.flex}>Running</Text>
          <Text muted numeric>
            {update}
          </Text>
        </View>
        {info.publishedAt && (
          <View style={[styles.row, styles.divider]}>
            <Text style={styles.flex}>Published</Text>
            <Text muted numeric>
              {published(info.publishedAt)}
            </Text>
          </View>
        )}
        {offerApk && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Get the Android app"
            onPress={() => void Linking.openURL(`${WEB_URL}/arena.apk`)}
            style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
            <Text style={styles.flex}>Get the Android app</Text>
            <Download size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        )}
        {me?.role === 'ADMIN' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try the dice roll"
            onPress={() => {
              // The dice are drawn over the app; a wide screen's pane is a window of its own above it, so it steps aside.
              onLeave?.();
              showDice({ title: 'Lucky Lives', lives: null, onDone: () => undefined });
            }}
            style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
            <Text style={styles.flex}>Try the dice roll</Text>
            <Dices size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        )}
        {me?.role === 'ADMIN' && (
          // A try-out (owner 2026-12-31): the Play tab's dice as the die a friend modelled in Blender, to set beside the app's own.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try the Blender dice"
            onPress={() => {
              onLeave?.();
              showDice({ title: 'Blender dice', lives: null, model: true, onDone: () => undefined });
            }}
            style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
            <Text style={styles.flex}>Try the Blender dice</Text>
            <Box size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        )}
        {me?.role === 'ADMIN' && (
          // A try-out (owner 2027-01-01): the Lucky Lives roll with the dice and the tray he made in Blender. Three fair
          // dice, nothing saved. Once he says yes they become the real roll (LivesRoll) and this row goes.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try the new Abdaal-made dice"
            onPress={() => {
              onLeave?.();
              showDice({ title: 'Lucky Lives', lives: null, tray: true, onDone: () => undefined });
            }}
            style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
            <Text style={styles.flex}>Try the new Abdaal-made dice</Text>
            <Dice5 size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      {(canAnnounce || announce === 'done') && (
        <View style={styles.announce}>
          {announce === 'done' ? (
            <Text muted>Announced. Android phones are getting a push.</Text>
          ) : (
            <>
              <Text variant="small" muted>
                This app is new. Tell everyone to install it.
              </Text>
              {announce !== 'idle' && announce !== 'busy' && <Text color={colors.danger}>{announce}</Text>}
              <Button title="Announce" busy={announce === 'busy'} onPress={() => void announceIt()} />
            </>
          )}
        </View>
      )}

      {info.source === 'web' ? (
        <Text variant="small" muted>
          The web app is always the latest version.
        </Text>
      ) : canCheck ? (
        <>
          {check === 'current' && <Text muted>You're on the latest version.</Text>}
          {check === 'failed' && <Text color={colors.danger}>Couldn't check. Try again when you're online.</Text>}
          {check === 'ready' ? (
            <Button title="Restart" onPress={() => void Updates.reloadAsync()} />
          ) : (
            <Button
              title={check === 'downloading' ? 'Downloading…' : 'Check'}
              kind="quiet"
              busy={check === 'checking' || check === 'downloading'}
              onPress={() => void run()}
            />
          )}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  announce: { gap: space.sm },
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  pressed: { backgroundColor: colors.surfaceRaised },
  credit: { marginRight: space.sm },
});
