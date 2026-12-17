import { useRouter } from 'expo-router';
import { ChevronLeft, History } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { FORMAT_NAMES, isOpen, month, useTournaments } from '@/src/core/tournaments/api';
import { PastRows } from '@/src/core/tournaments/EventsWide';
import { useLayout } from '@/src/theme/layout';
import { colors, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/**
 * Past tournaments (user decision 2026-12-14): a page from the history icon on Events. On tablets and
 * desktops Events lists them itself; opened directly, this page shows the same lines, centred.
 */
export function PastTournamentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const list = useTournaments(leagueId);
  const core = useLeagueCore(leagueId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));
  const nameOf = (id: number | null | undefined) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  const past = (list.data ?? []).filter((t) => !isOpen(t));
  const { wide, pageWidth, gutter } = useLayout();

  if (wide) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48 }}>
          <View style={[styles.page, { width: Math.min(pageWidth - gutter * 2, 760) }]}>
            <View style={styles.topWide}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
              <Text variant="title" accessibilityRole="header">Past tournaments</Text>
            </View>
            {list.isPending ? (
              <StateView loading />
            ) : past.length === 0 ? (
              <EmptyState icon={History} title="None yet" body="Finished tournaments show up here." />
            ) : (
              <PastRows leagueId={current?.id ?? 0} gameId={current?.gameId} tournaments={past} nameOf={nameOf} heading={false} />
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      {list.isPending ? (
        <StateView loading />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.section }]}>
          <Text variant="title">Past tournaments</Text>
          {past.length === 0 ? (
            <EmptyState icon={History} title="None yet" body="Finished tournaments show up here." />
          ) : (
            <Group>
              {past.map((t, i) => (
                <Row
                  key={t.id}
                  divider={i > 0}
                  onPress={() => router.push(`/tournaments/${t.id}`)}
                  label={t.status === 'finished' ? `${t.title}, won by ${nameOf(t.championUserId)}` : `${t.title}, cancelled`}>
                  <View style={styles.flex}>
                    <Text numberOfLines={1} muted={t.status === 'cancelled'}>
                      {t.title}
                    </Text>
                    <Text variant="small" muted>
                      {t.status === 'cancelled'
                        ? `Cancelled · ${month(t.createdAt)}`
                        : `${FORMAT_NAMES[t.format] ?? t.format} · ${t.entries.length} players · ${month(t.endedAt ?? t.createdAt)}`}
                    </Text>
                  </View>
                  {t.status === 'finished' && <Text variant="label" color={colors.winner}>{`♛ ${nameOf(t.championUserId)}`}</Text>}
                </Row>
              ))}
            </Group>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section },
  flex: { flex: 1 },
  page: { alignSelf: 'center', gap: space.section },
  topWide: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -10 },
});
