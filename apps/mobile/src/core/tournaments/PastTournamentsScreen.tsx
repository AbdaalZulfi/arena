import { useRouter } from 'expo-router';
import { ChevronLeft, History } from 'lucide-react-native';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { usePastTournaments, type Tournament } from '@/src/core/tournaments/api';
import { WonTournament } from '@/src/core/tournaments/TournamentCard';
import { useLayout } from '@/src/theme/layout';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { EmptyState } from '@/src/ui/EmptyState';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/**
 * Past tournaments (user decision 2026-12-14): a page from the history icon on Events. Each is its winner's poster,
 * the one Events shows after a win (owner 2027-01-02: "use the same concept that we have"), the latest first, and
 * more are fetched as you scroll. Two across where there's room.
 */
export function PastTournamentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const gameId = current?.gameId;
  const list = usePastTournaments(leagueId);
  const core = useLeagueCore(leagueId);
  const members = core.data?.members;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));
  const nameOf = useCallback((id: number | null | undefined) => members?.find((m) => m.userId === id)?.name ?? 'A player', [members]);
  const past = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const { wide, pageWidth, gutter } = useLayout();
  const columns = wide ? 2 : 1;
  const edge = wide ? gutter : space.edge;
  const width = Math.min(pageWidth - edge * 2, WIDEST);
  const each = Math.floor((width - (columns - 1) * space.lg) / columns);

  const poster = useCallback(({ item }: { item: Tournament }) => (
    <View style={{ width: each }}>
      <WonTournament tournament={item} leagueId={leagueId!} gameId={gameId} nameOf={nameOf} width={each} />
    </View>
  ), [each, leagueId, gameId, nameOf]);
  // One fetch at a time; after a failed one it waits for Try again.
  const more = () => {
    if (list.hasNextPage && !list.isFetching && !list.isFetchNextPageError) void list.fetchNextPage();
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      {leagueId === null || list.isPending ? (
        <StateView loading />
      ) : list.isError && past.length === 0 ? (
        <StateView message="Couldn't load the past tournaments." action={{ label: 'Try again', onPress: () => void list.refetch() }} />
      ) : (
        <FlatList
          key={columns}
          data={past}
          keyExtractor={(t) => String(t.id)}
          renderItem={poster}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          style={styles.root}
          contentContainerStyle={[styles.content, { width: width + edge * 2, paddingHorizontal: edge, paddingBottom: insets.bottom + space.section }]}
          ListHeaderComponent={<Text variant="title" accessibilityRole="header">Past tournaments</Text>}
          ListEmptyComponent={<EmptyState icon={History} title="None yet" body="Finished tournaments show up here." />}
          ListFooterComponent={
            list.isFetchNextPageError ? <Button title="Try again" kind="quiet" onPress={() => void list.fetchNextPage()} />
              : list.hasNextPage ? <View style={styles.more}><ActivityIndicator color={colors.textMuted} /></View> : undefined
          }
          onEndReached={more}
          onEndReachedThreshold={1.5}
          initialNumToRender={columns * 3}
          maxToRenderPerBatch={4}
          windowSize={5}
        />
      )}
    </View>
  );
}

/** Two posters across and the gap between them. */
const WIDEST = 1080;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { alignSelf: 'center', gap: space.lg },
  row: { gap: space.lg },
  more: { paddingVertical: space.lg },
});
