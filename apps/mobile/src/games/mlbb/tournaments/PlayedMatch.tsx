import { formatWinPct, headToHead, playerHeroes, playerLine, winRateByRole } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { MatchCardPlays } from '@/src/core/cards/CardFeed';
import { seriesLabel, when, type Series, type Tournament } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, useSeasonMatches, type MlbbBootstrap, type MlbbMatch } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Sheet } from '@/src/ui/Sheet';
import { asStats } from '@/src/games/mlbb/asStats';
import { Text } from '@/src/ui/Text';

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
 * A best-of match game by game, under its row in the Played history (user request 2026-12-17: every game
 * is its own round): "Game 2 · Tank", each side's hero and kills, the game's winner in amber. The game
 * numbers count a head start, so a final that began 1–0 shows game 2 first.
 */
export function PlayedGames({ leagueId, tournament, series }: { leagueId: number; tournament: Tournament; series: Series }) {
  const { boot, games } = useSeriesGames(leagueId, tournament, series);
  if (!boot || games.length === 0 || series.player1Id == null || series.player2Id == null) return null;
  const head = series.headStart1 + series.headStart2;
  return (
    <View style={styles.games}>
      {games.map(({ match }, i) => {
        const a = sideOf(boot, match, series.player1Id!);
        const b = sideOf(boot, match, series.player2Id!);
        const role = series.games.find((g) => g.matchId === match.id)?.role ?? match.role;
        const n = head + i + 1;
        return (
          <View key={match.id} style={styles.gameRow} accessible
            accessibilityLabel={`Game ${n}${role ? `, ${role}` : ''}: ${a.name} as ${a.hero?.name ?? 'unknown'} ${a.kills}, ${b.name} as ${b.hero?.name ?? 'unknown'} ${b.kills}. ${a.won ? a.name : b.name} won`}>
            <Text variant="small" muted numberOfLines={1} style={styles.gameNo}>{[`Game ${n}`, role].filter(Boolean).join(' · ')}</Text>
            <Text variant="small" numberOfLines={1} style={styles.gameLine}>
              <Text variant="small" color={a.won ? colors.winner : undefined} style={a.won ? styles.bold : undefined}>{a.hero?.name ?? '?'}</Text>
              <Text variant="small" numeric>{` ${a.kills}–${b.kills} `}</Text>
              <Text variant="small" color={b.won ? colors.winner : undefined} style={b.won ? styles.bold : undefined}>{b.hero?.name ?? '?'}</Text>
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** A played match's two heroes (Played history): the winner's with ♛, the loser's greyed. */
export function PlayedHeroes({ leagueId, tournament, series }: { leagueId: number; tournament: Tournament; series: Series }) {
  const { boot, games } = useSeriesGames(leagueId, tournament, series);
  const last = games[games.length - 1]?.match;
  const loserId = loserOf(series);
  if (!boot || !last || series.winnerId == null || loserId == null) return null;
  const winner = sideOf(boot, last, series.winnerId).hero;
  const loser = sideOf(boot, last, loserId).hero;
  return (
    <View style={styles.pair}>
      {winner && (
        <View>
          <Text fixed style={styles.smallCrown}>♛</Text>
          <Portrait boot={boot} hero={winner} size={40} />
        </View>
      )}
      {loser && <View style={styles.lost}><Portrait boot={boot} hero={loser} size={32} /></View>}
    </View>
  );
}

/**
 * A played match, opened from its row in Rounds (user request 2026-12-16): the two heroes with the kills
 * between them, the cards played in it game by game, then how the two players compare this season. The series' winner is on the left, as in
 * the row. A best of 3 is one card too (a player keeps their hero for all of
 * it), with a line of kills per match.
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
          {match && <Text variant="label" muted numberOfLines={1}>{`${games.length > 1 ? `Matches ${games.map((g) => g.match.matchNo).join(', ')}` : `Match ${match.matchNo}`} · ${when(match.createdAt)}`}</Text>}
        </View>
      }>
      {ready ? (
        <>
          <Duel boot={boot} matches={games.map((g) => g.match)} winnerId={series.winnerId!} loserId={loserId!} />
          <MatchCardPlays leagueId={leagueId} tournamentId={tournament.id} seriesId={series.id} head={series.headStart1 + series.headStart2} />
          <WinRates boot={boot} season={game.season.matches} match={match} left={sideOf(boot, match, series.winnerId!)} right={sideOf(boot, match, loserId!)}
            seasonName={game.season.name} />
        </>
      ) : (
        <Text muted>{loading ? 'Loading…' : "Couldn't load this match."}</Text>
      )}
    </Sheet>
  );
}

/** Hero against hero on the round's role colour, each match's kills in the middle. Only winners are amber. */
function Duel({ boot, matches, winnerId, loserId }: { boot: MlbbBootstrap; matches: MlbbMatch[]; winnerId: number; loserId: number }) {
  const role = matches[0]!.role;
  const lines = matches.map((m) => ({ id: m.id, left: sideOf(boot, m, winnerId), right: sideOf(boot, m, loserId) }));
  const { left, right } = lines[lines.length - 1]!;
  // Two-digit kills still fit between the portraits on a narrow phone.
  const narrow = useWindowDimensions().width < 360;
  const portrait = narrow ? 68 : 84;
  const small = narrow || lines.length > 1;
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
      accessibilityLabel={`${role ? `${role} round. ` : ''}${said(left)} beat ${said(right)}. Kills: ${lines.map((l) => `${l.left.kills} to ${l.right.kills}`).join(', ')}`}>
      <RoleSlice fill={fill} width={box.width} height={box.height} opacity={0.32} />
      {side(left, true)}
      <View style={styles.score}>
        {lines.map((l) => (
          <View key={l.id} style={styles.kills}>
            <Text fixed style={[styles.kill, small && styles.killSmall]} color={l.left.won ? colors.winner : colors.text}>{l.left.kills}</Text>
            <Text fixed style={[styles.dash, small && styles.dashSmall]} color={colors.textMuted}>–</Text>
            <Text fixed style={[styles.kill, small && styles.killSmall]} color={l.right.won ? colors.winner : colors.text}>{l.right.kills}</Text>
          </View>
        ))}
        <Text variant="small" muted>kills</Text>
      </View>
      {side(right, false)}
    </View>
  );
}

interface Rate {
  wins: number;
  played: number;
}

/**
 * The two players side by side over the season, this match included: against each other, with the hero
 * they played here, in this role's rounds, and overall. Each bar grows from the middle; the better side
 * is the bright one (amber stays for who won the match).
 */
function WinRates({ boot, season, match, left, right, seasonName }: {
  boot: MlbbBootstrap;
  season: MlbbMatch[];
  match: MlbbMatch;
  left: Side;
  right: Side;
  seasonName: string;
}) {
  const all = asStats(season);
  const names = new Map(boot.heroes.map((h) => [h.id, h.name]));
  const none: Rate = { wins: 0, played: 0 };
  const met = headToHead(all, left.userId, right.userId);
  const withHero = (s: Side): Rate => {
    const row = playerHeroes(all, s.userId, names, Infinity).find((h) => h.characterId === s.hero?.id);
    return row ? { wins: row.wins, played: row.picks } : none;
  };
  const inRole = (s: Side): Rate => (match.role ? winRateByRole(all, s.userId).get(match.role) : undefined) ?? none;
  const rows: { label: string; a: Rate; b: Rate }[] = [
    { label: 'Against each other', a: { wins: met.aWins, played: met.played }, b: { wins: met.bWins, played: met.played } },
    { label: 'With this hero', a: withHero(left), b: withHero(right) },
    ...(match.role ? [{ label: `${match.role} rounds`, a: inRole(left), b: inRole(right) }] : []),
    { label: 'All matches', a: playerLine(all, left.userId), b: playerLine(all, right.userId) },
  ];
  return (
    <View style={styles.rates}>
      <View style={styles.ratesHead}>
        <Text fixed accessibilityRole="header" style={styles.ratesTitle}>Win rate</Text>
        <Text variant="small" muted>{seasonName}</Text>
      </View>
      {rows.map((r) => (
        <RateRow key={r.label} {...r} left={left.name} right={right.name} />
      ))}
    </View>
  );
}

const pct = (r: Rate) => formatWinPct(r.wins, r.played).replace('.0%', '%');

function RateRow({ label, a, b, left, right }: { label: string; a: Rate; b: Rate; left: string; right: string }) {
  const share = (r: Rate) => (r.played === 0 ? 0 : r.wins / r.played);
  const bar = (r: Rate, other: Rate, style: object) => (
    <View style={[styles.track, style]}>
      <View style={{ width: `${share(r) * 100}%`, backgroundColor: share(r) >= share(other) ? colors.text : colors.textMuted }} />
    </View>
  );
  const said = (name: string, r: Rate) => `${name} ${r.played ? `won ${r.wins} of ${r.played}` : 'none yet'}`;
  return (
    <View style={styles.rate} accessible accessibilityLabel={`${label}: ${said(left, a)}, ${said(right, b)}`}>
      <View style={styles.rateLine}>
        <Text numeric style={styles.value} muted={share(a) < share(b)}>{pct(a)}</Text>
        <Text variant="label" muted numberOfLines={1}>{label}</Text>
        <Text numeric style={[styles.value, styles.right]} muted={share(b) < share(a)}>{pct(b)}</Text>
      </View>
      <View style={styles.bars}>
        {bar(a, b, styles.fromRight)}
        {bar(b, a, styles.fromLeft)}
      </View>
      <View style={styles.rateLine}>
        <Text variant="small" muted numeric>{`${a.wins} of ${a.played}`}</Text>
        <Text variant="small" muted numeric>{`${b.wins} of ${b.played}`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  games: { marginTop: space.xs, gap: 2 },
  gameRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  gameNo: { width: 108 },
  gameLine: { flex: 1 },
  bold: { fontFamily: fonts.bold },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  smallCrown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 14, lineHeight: 16, textAlign: 'center', marginBottom: -2 },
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
  rates: { gap: space.lg, marginTop: space.sm },
  ratesHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  ratesTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.text, letterSpacing: 0.4 },
  rate: { gap: space.xs },
  rateLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, minWidth: 64 },
  right: { textAlign: 'right' },
  bars: { flexDirection: 'row', gap: 2 },
  track: { flex: 1, flexDirection: 'row', height: 6, overflow: 'hidden', backgroundColor: colors.border },
  fromRight: { justifyContent: 'flex-end', borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  fromLeft: { borderTopRightRadius: 3, borderBottomRightRadius: 3 },
});
