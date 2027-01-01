import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Updates from 'expo-updates';
import { Download } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { WEB_URL } from '@/src/core/config';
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
export function VersionDetails({ info }: { info: AppVersionInfo }) {
  const [check, setCheck] = useState<Check>('idle');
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
      </View>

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
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  pressed: { backgroundColor: colors.surfaceRaised },
  credit: { marginRight: space.sm },
});
