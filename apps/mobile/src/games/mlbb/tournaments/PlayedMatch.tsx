import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { MatchCardPlays } from '@/src/core/cards/CardFeed';
import { bestOf, seriesLabel, type Series, type Tournament } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, useSeasonMatches, type MlbbBootstrap, type MlbbMatch } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useDragScroll } from '@/src/ui/useDragScroll';

type Hero = MlbbBootstrap['heroes'][number];

/**
 * The matches of a series, oldest first, each with the season it counts in: the tournament's (which may
 * have ended), or the current one when the season was closed halfway through the tournament.
 */
function useSeriesGames(leagueId: number, tournament: Tournament, series: Series) {
  const boot = useMlbbBootstrap(leagueId).data;
  const season = useSeasonMatches(leagueId, boot, tournament.seasonId);
  const seasonName = (id: number | undefined) => boot?.core.seasons.find((s) => s.id === id)?.name ?? 'This season';
  const pools = [
    { matches: season.matches ?? [], name: seasonName(tournament.seasonId) },
    { matches: boot?.matches ?? [], name: seasonName(boot?.core.season?.id) },
  ];
  const games = series.matchIds.flatMap((id) => {
    const pool = pools.find((p) => p.matches.some((m) => m.id === id));
    return pool ? [{ match: pool.matches.find((m) => m.id === id)!, season: pool }] : [];
  });
  return { boot, games, loading: season.loading };
}

/** One player's side of a match, whichever side they were saved on. */
function sideOf(boot: MlbbBootstrap, match: MlbbMatch, userId: number) {
  const first = match.player1Id === userId;
  const heroId = first ? match.character1Id : match.character2Id;
  return {
    userId,
    name: boot.core.members.find((m) => m.userId === userId)?.name ?? '?',
    kills: first ? match.score1 : match.score2,
    hero: boot.heroes.find((h) => h.id === heroId) ?? null,
    won: match.winnerId === userId,
  };
}
type Side = ReturnType<typeof sideOf>;

const loserOf = (s: Series) => (s.winnerId === s.player1Id ? s.player2Id : s.player1Id);

function Portrait({ boot, hero, size }: { boot: MlbbBootstrap; hero: Hero; size: number }) {
  const look = boot.roles.find((r) => r.name === hero.primaryRole);
  return (
    <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, look?.color)} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
  );
}

/**
 * A played match game by game, under its heading in the Played history: a card for each game (owner
 * 2026-12-19: each game its own card, never three squeezed into one). Each side's hero and name, the
 * kills between them, "Game 2 · Tank" under the kills; the game's winner in amber, the loser's hero
 * faded; the round's colour down its left edge, as in History. The game numbers count a head start,
 * so a final that began 1–0 shows game 2 first.
 */
export function PlayedGames({ leagueId, tournament, series }: { leagueId: number; tournament: Tournament; series: Series }) {
  const { boot, games } = useSeriesGames(leagueId, tournament, series);
  if (!boot || games.length === 0 || series.player1Id == null || series.player2Id == null) return null;
  const head = series.headStart1 + series.headStart2;
  const bestOf = series.winsNeeded > 1;
  const side = (s: Side, right?: boolean) => (
    <View style={[styles.gameSide, right && styles.gameSideRight]}>
      {/* Faded as one picture: Android fades each layer by itself otherwise, and the initials under the portrait show through. */}
      <View style={!s.won && styles.lost} needsOffscreenAlphaCompositing>
        {s.hero ? <Portrait boot={boot} hero={s.hero} size={40} /> : <View style={[styles.noHero, styles.gameNoHero]} />}
      </View>
      <View style={[styles.gameWho, right && styles.gameWhoRight]}>
        <Text numberOfLines={1} style={styles.bold} color={s.won ? colors.winner : undefined}>{s.won && !right ? `${s.name} ♛` : s.won ? `♛ ${s.name}` : s.name}</Text>
        <Text variant="small" muted numberOfLines={1}>{s.hero?.name ?? 'No hero'}</Text>
      </View>
    </View>
  );
  return (
    <View style={styles.games}>
      {games.map(({ match }, i) => {
        const a = sideOf(boot, match, series.player1Id!);
        const b = sideOf(boot, match, series.player2Id!);
        const role = series.games.find((g) => g.matchId === match.id)?.role ?? match.role;
        const n = head + i + 1;
        const label = [bestOf ? `Game ${n}` : null, role].filter(Boolean).join(' · ');
        return (
          <View key={match.id} style={styles.game} accessible
            accessibilityLabel={`${label ? `${label}: ` : ''}${a.name} as ${a.hero?.name ?? 'unknown'} ${a.kills}, ${b.name} as ${b.hero?.name ?? 'unknown'} ${b.kills}. ${a.won ? a.name : b.name} won`}>
            <View style={[styles.gameEdge, { backgroundColor: roleFill(role ?? '', boot.roles.find((r) => r.name === role)?.color) }]} />
            {side(a)}
            <View style={styles.gameMid}>
              <Text fixed numeric style={styles.gameScore}>
                <Text fixed style={styles.gameScore} color={a.won ? colors.winner : colors.text}>{a.kills}</Text>
                <Text fixed style={styles.gameScore} color={colors.textMuted}>–</Text>
                <Text fixed style={styles.gameScore} color={b.won ? colors.winner : colors.text}>{b.kills}</Text>
              </Text>
              {!!label && <Text variant="small" muted numberOfLines={1}>{label}</Text>}
            </View>
            {side(b, true)}
          </View>
        );
      })}
    </View>
  );
}

/**
 * A played match, opened from the Played history or the bracket: a page for each of its games, swiped
 * through (owner 2026-12-19: one game a card, and nothing on it that isn't the game). A page is the game's
 * two heroes with the kills between them on its round's colour, and the cards played in it. The match's
 * winner is on the left on every page; the crown is on whoever won that game.
 */
export function PlayedMatchSheet({ leagueId, tournament, series, onClose }: {
  leagueId: number;
  tournament: Tournament;
  series: Series;
  onClose: () => void;
}) {
  const sheet = useRef<BottomSheetModal>(null);
  const { boot, games, loading } = useSeriesGames(leagueId, tournament, series);
  useEffect(() => sheet.current?.present(), []);
  const [width, setWidth] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const pager = useDragScroll();
  const head = series.headStart1 + series.headStart2;

  const game = games[games.length - 1];
  const match = game?.match;
  const loserId = loserOf(series);
  const label = seriesLabel(tournament, series);
  const score = series.winsNeeded > 1 ? ` · ${Math.max(series.wins1, series.wins2)}–${Math.min(series.wins1, series.wins2)}` : '';
  const ready = boot && game && match && series.winnerId != null && loserId != null;

  return (
    <Sheet
      ref={sheet}
      title={label}
      onDismiss={onClose}
      heading={
        <View>
          <Text variant="heading" numberOfLines={1}>{`${label}${score}`}</Text>
          {!!bestOf(series) && <Text variant="label" muted numberOfLines={1}>{bestOf(series)}</Text>}
        </View>
      }>
      {ready ? (
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <ScrollView ref={pager.ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} style={webPages}
              onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
              {games.map((g, i) => {
                const role = series.games.find((x) => x.matchId === g.match.id)?.role ?? g.match.role;
                return (
                  <View key={g.match.id} style={[styles.page, { width }, webPage]}>
                    <Text variant="label" muted numberOfLines={1}>
                      {[games.length > 1 || head > 0 ? `Game ${head + i + 1}` : null, role].filter(Boolean).join(' · ')}
                    </Text>
                    <Duel boot={boot} match={g.match} role={role ?? null} winnerId={series.winnerId!} loserId={loserId!} />
                    <MatchCardPlays leagueId={leagueId} tournamentId={tournament.id} seriesId={series.id} game={head + i + 1} />
                  </View>
                );
              })}
            </ScrollView>
          )}
          {games.length > 1 && (
            <View style={styles.dots} accessibilityLabel={`Game ${page + 1} of ${games.length}`}>
              {games.map((g, i) => <View key={g.match.id} style={[styles.dot, i === page && styles.dotOn]} />)}
            </View>
          )}
        </View>
      ) : (
        <Text muted>{loading ? 'Loading…' : "Couldn't load this match."}</Text>
      )}
    </Sheet>
  );
}

/** One game: hero against hero on its round's role colour, the kills in the middle. Only the game's winner is amber. */
function Duel({ boot, match, role, winnerId, loserId }: { boot: MlbbBootstrap; match: MlbbMatch; role: string | null; winnerId: number; loserId: number }) {
  const left = sideOf(boot, match, winnerId);
  const right = sideOf(boot, match, loserId);
  // Two-digit kills still fit between the portraits on a narrow phone.
  const narrow = useWindowDimensions().width < 360;
  const portrait = narrow ? 68 : 84;
  const small = narrow;
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const fill = roleFill(role ?? '', boot.roles.find((r) => r.name === role)?.color);
  const side = (s: Side, won: boolean) => (
    <View style={{ width: portrait + (narrow ? 16 : 20), alignItems: 'center' }}>
      <Text fixed style={[styles.crown, !won && styles.hidden]}>♛</Text>
      <View style={[styles.frame, won && styles.frameWon]}>
        {s.hero ? <Portrait boot={boot} hero={s.hero} size={portrait} /> : <View style={[styles.noHero, { width: portrait, height: portrait }]} />}
      </View>
      <Text fixed style={styles.name} color={won ? colors.winner : colors.text} numberOfLines={1}>{s.name}</Text>
      <Text variant="small" muted numberOfLines={1}>{s.hero?.name ?? 'No hero'}</Text>
    </View>
  );
  const said = (s: Side) => `${s.name}${s.hero ? ` as ${s.hero.name}` : ''}`;
  return (
    <View
      style={[styles.duel, { borderColor: fill }]}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      accessible
      accessibilityLabel={`${role ? `${role} round. ` : ''}${said(left.won ? left : right)} beat ${said(left.won ? right : left)}. Kills: ${left.kills} to ${right.kills}`}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      {side(left, left.won)}
      <View style={styles.score}>
        <View style={styles.kills}>
          <Text fixed style={[styles.kill, small && styles.killSmall]} color={left.won ? colors.winner : colors.text}>{left.kills}</Text>
          <Text fixed style={[styles.dash, small && styles.dashSmall]} color={colors.textMuted}>–</Text>
          <Text fixed style={[styles.kill, small && styles.killSmall]} color={right.won ? colors.winner : colors.text}>{right.kills}</Text>
        </View>
        <Text variant="small" muted>kills</Text>
      </View>
      {side(right, right.won)}
    </View>
  );
}

// The web needs to be told to stop on each page (React Native's paging doesn't carry over).
const webPages = Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as object) : null;
const webPage = Platform.OS === 'web' ? ({ scrollSnapAlign: 'start' } as object) : null;

const styles = StyleSheet.create({
  page: { gap: space.md },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: space.md },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotOn: { width: 18, backgroundColor: colors.text },
  games: { gap: space.sm },
  game: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 68, paddingLeft: space.md + 3, paddingRight: space.md, paddingVertical: space.sm, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  gameEdge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  gameSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 0 },
  gameSideRight: { flexDirection: 'row-reverse' },
  gameWho: { flexShrink: 1, minWidth: 0 },
  gameWhoRight: { alignItems: 'flex-end' },
  gameMid: { alignItems: 'center', minWidth: 76 },
  gameScore: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, letterSpacing: 0.5 },
  gameNoHero: { width: 40, height: 40 },
  bold: { fontFamily: fonts.bold },
  lost: { opacity: 0.4 },
  duel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.sm, paddingTop: space.sm, paddingBottom: space.lg, borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 20, lineHeight: 24 },
  hidden: { opacity: 0 },
  frame: { borderWidth: 2, borderColor: colors.border, borderRadius: radius.surface },
  frameWon: { borderColor: colors.winner },
  noHero: { backgroundColor: colors.surfaceRaised, borderRadius: radius.control },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: 0.4, marginTop: space.sm },
  score: { flexShrink: 1, alignItems: 'center' },
  kills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kill: { fontFamily: fonts.display, fontSize: 48, lineHeight: 50 },
  killSmall: { fontSize: 36, lineHeight: 40 },
  dash: { fontFamily: fonts.display, fontSize: 28, lineHeight: 50 },
  dashSmall: { fontSize: 22, lineHeight: 40 },
});
