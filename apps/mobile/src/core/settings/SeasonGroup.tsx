import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { apiMessage } from '@/src/core/apiError';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/**
 * The next season's name: the current name with its number raised ("Season 1" → "Season 2"),
 * or "Season N+1" when the name has no number at the end.
 */
export function nextSeasonName(current: string | undefined, seasonCount: number): string {
  const m = current?.match(/^(.*?)(\d+)\s*$/);
  if (m) return `${m[1]}${Number(m[2]) + 1}`;
  return `Season ${seasonCount + 1}`;
}

/**
 * Settings › Season (admin, PLAN.md 8.6), the last admin group: end the current season and start
 * the next, named automatically. A confirmation sheet guards against a stray tap; nothing to type.
 * Ended seasons stay readable in History and Stats.
 */
export function SeasonGroup({ leagueId }: { leagueId: number }) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const league = useLeagueCore(leagueId);
  const sheet = useRef<BottomSheetModal>(null);
  const current = league.data?.season ?? null;
  const next = nextSeasonName(current?.name, league.data?.seasons.length ?? 0);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const close = async () => {
    setBusy(true);
    setError(null);
    const { error: e, response } = await session.client.POST('/v1/leagues/{leagueId}/seasons/close', {
      params: { path: { leagueId } },
      body: { confirm: 'CLOSE', newName: next },
    });
    setBusy(false);
    if (!response.ok) return setError(apiMessage(e, "Couldn't close the season."));
    sheet.current?.dismiss();
    await queryClient.invalidateQueries();
    toast.show({ message: `${current?.name ?? 'The season'} closed. ${next} has started.` });
  };

  return (
    <Group inSheet>
      <Row>
        <View style={styles.flex}>
          <Text variant="label" muted>
            Current season
          </Text>
          <Text variant="subheading">{current?.name ?? 'None'}</Text>
        </View>
      </Row>
      <View style={[styles.action, styles.divider]}>
        <Button
          title="Close season"
          kind="danger"
          disabled={!current}
          onPress={() => {
            setError(null);
            sheet.current?.present();
          }}
        />
      </View>

      <Sheet ref={sheet} title={`Close ${current?.name ?? 'the season'}?`} stack="push">
        <Text>
          <Text style={styles.bold}>{next}</Text> starts right away. {current?.name ?? 'This season'}&apos;s matches and
          stats stay in History and Stats.
        </Text>
        <Text muted>This can&apos;t be undone.</Text>
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title={`Close and start ${next}`} kind="danger" onPress={close} busy={busy} />
        <Button title="Keep playing" kind="quiet" onPress={() => sheet.current?.dismiss()} />
      </Sheet>
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bold },
  action: { padding: space.lg },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
