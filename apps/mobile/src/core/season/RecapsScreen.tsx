import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { useTournaments } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/**
 * Your recaps in one place (owner 2026-12-18: "a collection of all my recaps", no buttons for them
 * anywhere else): your poster to share, then each season newest first, its recap once it's over and the
 * recaps of the tournaments you played in it.
 */
export function RecapsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const tournaments = useTournaments(leagueId);
  const { pageWidth, gutter, wide } = useLayout();
  const module = current ? gameModules[current.gameId] : undefined;
  const Preview = module?.PosterPreview;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  if (core.isPending || tournaments.isPending) return <StateView loading />;
  if (!me || !core.data) return <StateView message="Couldn't load your recaps." action={{ label: 'Try again', onPress: () => void core.refetch() }} />;

  const content = Math.min(pageWidth - gutter * 2, wide ? 640 : 9999);
  const played = (tournaments.data ?? []).filter(
    (t) => t.status === 'finished' && t.entries.some((e) => e.userId === me.id) && !!module?.TournamentRecap,
  );
  // Newest season first (the API's order); a season shows when it has a recap or a tournament of yours.
  const seasons = core.data.seasons
    .map((s) => ({ season: s, recap: !!s.endedAt && !!module?.SeasonRecap, tournaments: played.filter((t) => t.seasonId === s.id) }))
    .filter((s) => s.recap || s.tournaments.length > 0);
  const posterWidth = Math.min(content, 240);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section, paddingHorizontal: gutter }}>
        <View style={[styles.page, { width: content }]}>
          <View style={styles.top}>
            <IconButton icon={ChevronLeft} label="Back" onPress={back} />
          </View>
          <Text fixed style={styles.title} accessibilityRole="header">Recaps</Text>

          {Preview && leagueId !== null && (
            <Pressable accessibilityRole="button" accessibilityLabel="Your poster. Open it to share" onPress={() => router.push('/poster')}
              style={({ pressed }) => [styles.poster, pressed && styles.pressed]}>
              <Preview leagueId={leagueId} userId={me.id} width={posterWidth} />
            </Pressable>
          )}

          {seasons.length === 0 && <Text muted>Nothing yet. Play a tournament.</Text>}
          {seasons.map(({ season, recap, tournaments: list }) => (
            <Group key={season.id} title={season.name}>
              {recap && (
                <Row label={`${season.name} recap`}
                  onPress={() => router.push({ pathname: '/recap/[seasonId]', params: { seasonId: String(season.id) } })}>
                  <View style={styles.flex}>
                    <Text numberOfLines={1}>The season</Text>
                  </View>
                  <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                </Row>
              )}
              {list.map((t, i) => (
                <Row key={t.id} divider={recap || i > 0} label={`${t.title} recap`}
                  onPress={() => router.push({ pathname: '/recap/tournament/[tournamentId]', params: { tournamentId: String(t.id) } })}>
                  <View style={styles.flex}>
                    <Text numberOfLines={1} color={t.championUserId === me.id ? colors.winner : undefined}>
                      {t.championUserId === me.id ? `♛ ${t.title}` : t.title}
                    </Text>
                    {t.endedAt && <Text variant="small" muted>{dateFormat.format(new Date(t.endedAt))}</Text>}
                  </View>
                  <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                </Row>
              ))}
            </Group>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { alignSelf: 'center', gap: space.lg },
  top: { marginLeft: -10, minHeight: space.touch },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52, color: colors.text, letterSpacing: 0.6 },
  poster: { alignSelf: 'center' },
  pressed: { opacity: 0.85 },
  flex: { flex: 1, gap: 2 },
});
