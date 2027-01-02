import { Check, ChevronDown, ChevronRight, ChevronUp, Eye, Lock, Play, Users } from 'lucide-react-native';
import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Worn } from '@/src/core/tags/Worn';
import { bestOf, gameOn, HILL_WINS, hillOf, lastRoundGames, placeholders, seriesLabel, table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { useSeriesOn } from '@/src/core/tournaments/live';
import { useOpenMatch, type MatchRevealProps } from '@/src/core/tournaments/openMatch';
import { gameModules } from '@/src/games/registry';
import { livesRule } from '@/src/core/tournaments/story';
import { readinessLine, seriesAction, useReadiness, type Readiness } from '@/src/core/tournaments/readiness';
import { colors, fonts, iconStroke, radius, space, onFill } from '@/src/theme/tokens';
import { OpponentChoosing } from '@/src/core/cards/MatchCards';
import { PulseDot } from '@/src/ui/PulseDot';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { useDragScroll } from '@/src/ui/useDragScroll';
import { Text } from '@/src/ui/Text';

export interface RoleLook {
  name: string;
  color?: string | null;
  icon?: string | null;
}

interface Props {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  roles: RoleLook[];
  /** Who may press Play on a series: its two players and the admin. */
  myId: number | null;
  isAdmin: boolean;
  /** The league's game: its "get ready" step before a match (MLBB: the blind hero pick). */
  gameId?: string;
  /**
   * Tablets and desktops (PLAN.md 8, 2026-12-17): the column it stands in (phones: the window less its
   * edges), which parts to show and in what order (phones: all, as below), Played in two columns, and the
   * Your turn cards on their side (the fight on the left, the module's panel on the right).
   */
  width?: number;
  parts?: Part[];
  playedColumns?: 1 | 2;
  horizontal?: boolean;
}

export type Part = 'stage' | 'turn' | 'others' | 'played';
const ALL_PARTS: Part[] = ['stage', 'turn', 'others', 'played'];

interface Stage {
  key: string;
  name: string;
  /** Right of the name: "2 of 6 played", "Best of 3". */
  meta: string;
  series: Series[];
  /** Collapsed: one line saying what it is or how it ended. */
  summary: string;
  /** How far along it is, 0 to 1, when that isn't its share of games played. */
  filled?: number;
}

/**
 * The tournament's Overview once it has rounds (it was the Rounds tab until 2026-12-16; user decisions
 * 2026-12-14, from the mockups): the current stage in one line; Your turn as a
 * swiper of fight cards, one per match on you, playable in any order (Rauf busy, Arsalan here: play
 * Arsalan); the other players' open matches folded into one line; then Played, the round history.
 */
export function RoundsView({ tournament: t, leagueId, nameOf, roles, myId, isAdmin, gameId, width: column, parts = ALL_PARTS, playedColumns = 1, horizontal }: Props) {
  const openMatch = useOpenMatch(gameId ? gameModules[gameId]?.MatchReveal : undefined);
  const { width: screen } = useWindowDimensions();
  // In a column (wide screens) the swiper stays inside it; on a phone it runs to the window's edges.
  const inColumn = column !== undefined;
  const width = column ?? screen - space.edge * 2;
  const stages = buildStages(t, nameOf);
  const { ready, step } = useReadiness(gameId, leagueId, t.status === 'live' ? t.id : null);
  const on = useSeriesOn(leagueId, gameId);
  const p = { reveal: gameId ? gameModules[gameId]?.MatchReveal : undefined, t, leagueId, nameOf, roles, myId, isAdmin, ready, on, verb: step?.verb ?? null, done: step?.done ?? null };
  const module = gameId ? gameModules[gameId] : undefined;
  const [readyFor, setReadyFor] = useState<Series | null>(null);
  const ReadyFor = module?.tournamentSeries?.ReadyFor;
  const Details = module?.tournamentSeries?.Details;
  const [detailsOf, setDetailsOf] = useState<Series | null>(null);
  // Closed until you open it, unless one of them is being played right now.
  const [othersChosen, setOthersOpen] = useState<boolean | null>(null);
  const [page, setPage] = useState<number>(0);
  const swiper = useDragScroll();

  const live = t.status === 'live';
  const open = t.series.filter((s) => s.winnerId == null && s.player1Id != null && s.player2Id != null && s.role != null);
  // Your matches, ready ones first (user decision 2026-12-14): both heroes in, so you can start right
  // away; then the ones waiting on your pick; then the ones waiting on theirs. Round order within each.
  const readiness = (x: Series): number => {
    const r = ready?.[x.id] ?? [false, false];
    const mineSide = x.player1Id === myId ? 0 : 1;
    return r[0] && r[1] ? 0 : !r[mineSide] ? 1 : 2;
  };
  const mine = live && myId !== null
    ? open.filter((s) => s.player1Id === myId || s.player2Id === myId).sort((x, y) => readiness(x) - readiness(y) || x.round - y.round || x.slot - y.slot)
    : [];
  const others = live ? open.filter((s) => !mine.includes(s)) : [];
  const othersOpen = othersChosen ?? others.some((s) => on.includes(s.id));
  const played = t.series.filter((s) => s.winnerId != null).sort((x, y) => y.round - x.round || y.slot - x.slot);
  const current = stages.find((st) => st.series.some((x) => x.winnerId == null));
  const cardWidth = mine.length > 1 ? width - 28 : width;
  const playedWidth = playedColumns === 2 ? (width - space.md) / 2 : undefined;
  const play = (s: Series) =>
    openMatch({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, !!ready?.[s.id]?.[0] && !!ready?.[s.id]?.[1]);

  const part: Record<Part, () => ReactNode> = {
    stage: () => (
      /* Just the current stage (user decision 2026-12-14). */
      current && !t.championUserId ? (
        <View style={styles.now}>
          <View style={styles.nowRow}>
            <Text fixed style={styles.nowName} numberOfLines={1}>{current.name}</Text>
            <Text variant="small" muted>{current.meta}</Text>
          </View>
          <View style={styles.nowBar}>
            <View style={[styles.nowFill, { width: `${Math.round(100 * (current.filled ?? current.series.filter((x) => x.winnerId != null).length / Math.max(1, current.series.length)))}%` }]} />
          </View>
        </View>
      ) : null
    ),
    turn: () => mine.length > 0 && myId !== null && (
        <View style={styles.section}>
          <SectionHead title="Your turn" count={mine.length} />
          <ScrollView ref={swiper.ref} horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast"
            snapToInterval={cardWidth + space.sm} snapToAlignment="start" disableIntervalMomentum
            scrollEnabled={mine.length > 1} contentContainerStyle={[styles.swiper, inColumn && styles.swiperIn]} style={[styles.swiperBox, inColumn && styles.swiperBoxIn, webSnap]}
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (cardWidth + space.sm)))} scrollEventThrottle={32}>
            {mine.map((s) => (
              <MatchCard key={s.id} series={s} width={cardWidth} snap={mine.length > 1} horizontal={horizontal} {...p} avatar={module?.ProfileAvatar}
                panel={module?.tournamentSeries ? (
                  <module.tournamentSeries.Panel leagueId={leagueId} series={s} myId={myId}
                    opponentName={nameOf(s.player1Id === myId ? s.player2Id : s.player1Id)} onPlay={() => play(s)} />
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => play(s)} style={styles.plainPlay}>
                    <Text variant="label" color={colors.onAccent}>Play</Text>
                  </Pressable>
                )} />
            ))}
          </ScrollView>
          {mine.length > 1 && (
            <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {mine.map((s, i) => (
                <Pressable key={s.id} hitSlop={{ top: 12, bottom: 12, left: 3, right: 3 }} focusable={false}
                  onPress={() => swiper.scroll.current?.scrollTo({ x: i * (cardWidth + space.sm), animated: true })}
                  style={[styles.dotPage, i === Math.min(page, mine.length - 1) && styles.dotOn]} />
              ))}
            </View>
          )}
        </View>
    ),
    others: () => others.length > 0 && (
        <View style={styles.section}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: othersOpen }}
            accessibilityLabel={`${others.length} other ${others.length === 1 ? 'match' : 'matches'} still to play`}
            onPress={() => setOthersOpen(!othersOpen)} style={({ pressed }) => [styles.others, pressed && styles.rowPressed]}>
            <Users size={18} strokeWidth={iconStroke} color={colors.textMuted} />
            <Text style={styles.flex}>{`${others.length} other ${others.length === 1 ? 'match' : 'matches'} still to play`}</Text>
            {othersOpen ? <ChevronUp size={18} strokeWidth={iconStroke} color={colors.textMuted} /> : <ChevronDown size={18} strokeWidth={iconStroke} color={colors.textMuted} />}
          </Pressable>
          {othersOpen && (
            <View style={styles.card}>
              {others.map((s, j) => (
                <SeriesRow key={s.id} series={s} divider={j > 0} placeholder={placeholders(t, s, nameOf)} {...p} onReadyFor={ReadyFor ? () => setReadyFor(s) : undefined} />
              ))}
            </View>
          )}
          {ReadyFor && readyFor && <ReadyFor leagueId={leagueId} series={readyFor} onClose={() => setReadyFor(null)} />}
        </View>
    ),
    played: () => played.length > 0 && (
        <View style={styles.section}>
          <SectionHead title="Played" count={played.length} />
          <View style={playedWidth ? styles.grid : styles.list}>
          {played.map((s) => {
            const loser = s.winnerId === s.player1Id ? s.player2Id : s.player1Id;
            const bestOf = s.winsNeeded > 1;
            const Games = module?.tournamentSeries?.Games;
            // A match is a heading (which match, who won it) over a card for each of its games (owner
            // 2026-12-19: never three games squeezed into one card). The whole block opens the match.
            return (
              <Pressable key={s.id} accessibilityRole="button" disabled={!Details} onPress={() => setDetailsOf(s)}
                accessibilityLabel={`${nameOf(s.winnerId)} beat ${nameOf(loser)}, ${seriesLabel(t, s)}. See the match`}
                style={({ pressed }) => [styles.played, playedWidth !== undefined && { width: playedWidth }, pressed && styles.playedPressed]}>
                <View style={styles.playedHead}>
                  <Text numberOfLines={1} style={styles.playedStage}>{seriesLabel(t, s)}</Text>
                  <Text variant="small" muted numberOfLines={1} style={styles.playedWho}>
                    <Text variant="small" style={styles.amberBold}>{nameOf(s.winnerId)}</Text>
                    {` beat ${nameOf(loser)}${bestOf ? ` ${Math.max(s.wins1, s.wins2)}–${Math.min(s.wins1, s.wins2)}` : ''}`}
                  </Text>
                  {Details && <ChevronRight size={18} strokeWidth={iconStroke} color={colors.textMuted} />}
                </View>
                {Games && <Games leagueId={leagueId} tournament={t} series={s} />}
              </Pressable>
            );
          })}
          </View>
          {Details && detailsOf && <Details leagueId={leagueId} tournament={t} series={detailsOf} onClose={() => setDetailsOf(null)} />}
        </View>
    ),
  };

  // Nothing to show (a guest's Your turn on a tablet): no box, so the page keeps its spacing.
  const shown = parts.map((k) => [k, part[k]()] as const).filter(([, node]) => !!node);
  if (shown.length === 0) return null;
  return (
    <View style={styles.root}>
      {shown.map(([k, node]) => <Fragment key={k}>{node}</Fragment>)}
    </View>
  );
}

function SectionHead({ title, count }: { title: string; count: number }) {
  return (
    <View style={styles.sectionHead}>
      <Text fixed style={styles.sectionTitle}>{title}</Text>
      <Text variant="small" muted>{String(count)}</Text>
    </View>
  );
}

// The web build has no native paging: CSS scroll snapping lands each swipe on a card.
const webSnap = Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as object) : null;
const webSnapCard = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as object) : null;

type Avatar = ComponentType<{ leagueId: number; userId: number; name: string; size: number }>;
/** A face on a fight card. No ring around it (owner 2026-12-18): the title's border is its edge. */
const FACE = 88;

/** A fight card: the round's role, both faces with their pick badge, a big VS, and the module's panel. */
function MatchCard({ series: s, width, panel, snap, horizontal, avatar: Face, ...p }: ItemProps & { series: Series; width: number; panel: ReactNode; snap: boolean; horizontal?: boolean; avatar?: Avatar }) {
  const look = p.roles.find((r) => r.name.toLowerCase() === (s.role ?? '').toLowerCase());
  const fill = roleFill(s.role ?? '', look?.color);
  const Icon = roleIcon(look?.icon);
  const picks = p.ready?.[s.id] ?? [false, false];
  const [h, setH] = useState<number>(300);
  const side = (uid: number | null | undefined, picked: boolean, you: boolean) => (
    <View style={styles.side}>
      <View style={styles.faceRing}>
        {Face && uid != null ? <Face leagueId={p.leagueId} userId={uid} name={p.nameOf(uid)} size={FACE} /> : <View style={styles.faceStub} />}
        <View style={[styles.badge, picked ? styles.badgeOk : styles.badgeNo]}>
          {picked ? <Check size={13} strokeWidth={3} color={colors.onAccent} /> : <Lock size={12} strokeWidth={2.5} color={colors.textMuted} />}
        </View>
      </View>
      <Worn userId={uid} size={24} middle><Text fixed style={styles.sideName} numberOfLines={1}>{p.nameOf(uid)}</Text></Worn>
      {!you && !picked && p.myId != null && (s.player1Id === p.myId || s.player2Id === p.myId) && p.t.status === 'live'
        ? <OpponentChoosing leagueId={p.leagueId} seriesId={s.id} fallback="Not yet" />
        : <Text variant="small" muted>{you ? 'You' : picked ? 'Picked' : 'Not yet'}</Text>}
    </View>
  );
  const meFirst = s.player1Id === p.myId;
  // A best-of match: which game is on and the score so far (user decision 2026-12-17: every game is its own round).
  const on = gameOn(s);
  const head = (
    <View style={styles.matchHead}>
      <View style={[styles.roleDot, { backgroundColor: fill }]}>
        <Icon size={13} strokeWidth={2.5} color={onFill(fill)} />
      </View>
      <Text variant="small" numberOfLines={1} style={styles.flex}>
        {[seriesLabel(p.t, s), bestOf(s), on ? `Game ${on.game}` : null, s.role, s.chargedBy != null ? `${s.chargedBy === p.myId ? 'You' : p.nameOf(s.chargedBy)} charged` : null].filter(Boolean).join(' · ')}
      </Text>
      {on && (
        <Text variant="label" numeric style={styles.bold} accessibilityLabel={`${on.score} so far`}>
          {on.score}
        </Text>
      )}
    </View>
  );
  const duel = (
    <View style={styles.duel}>
      {meFirst ? side(s.player1Id, picks[0], true) : side(s.player2Id, picks[1], true)}
      <Text fixed style={styles.vs}>VS</Text>
      {meFirst ? side(s.player2Id, picks[1], false) : side(s.player1Id, picks[0], false)}
    </View>
  );
  if (horizontal) {
    // Tablets: the fight on the left with the role's colour cut behind it, the module's panel beside it.
    return (
      <View style={[styles.match, styles.matchSide, { width, borderColor: fill }, snap && webSnapCard]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        <Svg style={StyleSheet.absoluteFill} width={width} height={h} pointerEvents="none">
          <Polygon points={`0,0 ${FIGHT_W * 0.78},0 ${FIGHT_W * 0.52},${h} 0,${h}`} fill={fill} fillOpacity={0.32} />
        </Svg>
        <View style={[styles.fight, { width: FIGHT_W }]}>
          {head}
          {duel}
        </View>
        <View style={styles.sidePanel}>{panel}</View>
      </View>
    );
  }
  return (
    <View style={[styles.match, { width, borderColor: fill }, snap && webSnapCard]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {/* The role's colour on one half, cut on the diagonal (MLBB's match screen). */}
      <Svg style={StyleSheet.absoluteFill} width={width} height={h} pointerEvents="none">
        <Polygon points={`0,0 ${width * 0.62},0 ${width * 0.38},${h} 0,${h}`} fill={fill} fillOpacity={0.32} />
      </Svg>
      {head}
      {duel}
      {panel}
    </View>
  );
}

function buildStages(t: Tournament, nameOf: (id: number | null | undefined) => string): Stage[] {
  const out: Stage[] = [];
  const played = (list: Series[]) => list.filter((s) => s.winnerId != null).length;
  const forKing = t.format === 'king_of_the_hill';
  // The Joust: the rounds before the last one, then the last, where the Charges are.
  const early = t.series.filter((s) => s.stage === 'round_robin');
  if (early.length > 0) {
    const rounds = new Set(early.map((s) => s.round)).size;
    out.push({
      key: 'round_robin',
      name: rounds === 1 ? 'Round 1' : rounds === 2 ? 'Rounds 1 and 2' : `Rounds 1 to ${rounds}`,
      meta: `${played(early)} of ${early.length} played`,
      series: early,
      summary: 'Most wins takes the title.',
    });
  }
  const last = t.series.filter((s) => s.stage === 'joust');
  if (last.length > 0) {
    const all = Math.max(last.length, lastRoundGames(t));
    out.push({ key: 'joust', name: 'Last round', meta: `${played(last)} of ${all} played`, series: last, filled: played(last) / all, summary: 'Everyone has one Charge.' });
  }
  const group = t.series.filter((s) => s.stage === 'qualifier' || s.stage === 'group');
  if (group.length > 0) {
    const stage = group[0].stage;
    const top = table(t, [stage]);
    const done = played(group) === group.length;
    out.push({
      key: stage,
      name: forKing ? 'First round' : stage === 'qualifier' ? 'Qualifier' : 'Group stage',
      meta: `${played(group)} of ${group.length} played`,
      series: group,
      summary: done
        ? forKing ? `${nameOf(top[0]?.userId)} was the first king` : `Seeds: ${top.map((r) => nameOf(r.userId)).join(', ')}`
        : forKing ? 'Everyone plays everyone. Most wins is the first king.' : 'Everyone plays everyone. It sets the seeds.',
    });
  }
  // Double elimination's knockout, in the order it's played: the upper semis, the upper final, the lower
  // bracket, the grand final.
  t.series
    .filter((s) => s.stage === 'upper' || s.stage === 'lower' || s.stage === 'grand')
    .sort((a, b) => a.round - b.round || a.slot - b.slot)
    .forEach((s) => {
      const ph = placeholders(t, s, nameOf);
      out.push({
        key: `ko-${s.id}`,
        name: seriesLabel(t, s),
        meta: `Best of ${s.winsNeeded * 2 - 1}`,
        series: [s],
        summary: s.winnerId != null ? `♛ ${nameOf(s.winnerId)} won ${Math.max(s.wins1, s.wins2)}–${Math.min(s.wins1, s.wins2)}` : `${ph.a} vs ${ph.b}`,
      });
    });
  const rungs = t.series.filter((s) => s.stage === 'climb');
  rungs.forEach((s, i) => {
    const final = i === rungs.length - 1;
    const ph = placeholders(t, s, nameOf);
    out.push({
      key: `rung-${s.id}`,
      name: t.format === 'challenge' ? 'The match' : final ? 'The final' : `Rung ${i + 1}`,
      meta: `Best of ${s.winsNeeded * 2 - 1}`,
      series: [s],
      summary: s.winnerId != null ? `♛ ${nameOf(s.winnerId)} won ${Math.max(s.wins1, s.wins2)}–${Math.min(s.wins1, s.wins2)}` : `${ph.a} vs ${ph.b}${s.headStart2 > 0 ? ', 1–0 up' : ''}`,
    });
  });
  // Lucky Lives: a round at a time, everyone still in against everyone else, each with who has run out in it.
  const lives = t.series.filter((s) => s.stage === 'lives');
  [...new Set(lives.map((s) => s.round))].sort((a, b) => a - b).forEach((round) => {
    const games = lives.filter((s) => s.round === round);
    const out_ = t.entries.filter((e) => e.outInRound === round).map((e) => nameOf(e.userId));
    out.push({
      key: `lives-${round}`,
      name: `Round ${round}`,
      meta: games.length === 1 ? 'One game' : `${played(games)} of ${games.length} played`,
      series: games,
      summary: out_.length > 0 ? `${out_.join(' and ')} ran out of lives` : livesRule(round),
    });
  });
  // The Climb: a round at a time, everyone against everyone.
  const climbs = t.series.filter((s) => s.stage === 'ladder');
  [...new Set(climbs.map((s) => s.round))].sort((a, b) => a - b).forEach((round) => {
    const games = climbs.filter((s) => s.round === round);
    out.push({ key: `ladder-${round}`, name: `Round ${round}`, meta: `${played(games)} of ${games.length} played`, series: games, summary: 'A win is a step up, a loss a step down' });
  });
  // Bounty: a round at a time, everyone against everyone.
  const hunts = t.series.filter((s) => s.stage === 'bounty');
  [...new Set(hunts.map((s) => s.round))].sort((a, b) => a - b).forEach((round) => {
    const games = hunts.filter((s) => s.round === round);
    out.push({ key: `bounty-${round}`, name: `Round ${round}`, meta: `${played(games)} of ${games.length} played`, series: games, summary: 'Beat someone and you get their bounty' });
  });
  // King of the Hill: one game after another until somebody has three wins as king; the bar is how near the nearest is.
  const hill = hillOf(t);
  if (hill) {
    const games = t.series.filter((s) => s.stage === 'hill');
    const most = Math.max(...hill.wins.values());
    out.push({
      key: 'hill',
      name: 'The hill',
      meta: `Game ${games.length} · first to ${HILL_WINS} wins as king`,
      series: games,
      filled: most / HILL_WINS,
      summary: `${nameOf(hill.king)} is king`,
    });
  }
  const decider = t.series.find((s) => s.stage === 'decider');
  if (decider) {
    out.push({
      key: 'decider',
      name: 'Decider',
      meta: 'One game',
      series: [decider],
      summary: decider.winnerId != null ? `♛ ${nameOf(decider.winnerId)} won it` : 'The top two finished level',
    });
  }
  return out;
}

interface ItemProps {
  reveal?: ComponentType<MatchRevealProps>;
  t: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  roles: RoleLook[];
  myId: number | null;
  isAdmin: boolean;
  ready: Readiness;
  /** The series being played right now. */
  on: number[];
  /** The module's step: "Pick" and "picked" (null: none, play straight away). */
  verb: string | null;
  done: string | null;
}

function RoleDot({ role, roles }: { role: string | null | undefined; roles: RoleLook[] }) {
  if (!role) return <View style={styles.roleSpacer} />;
  const look = roles.find((r) => r.name.toLowerCase() === role.toLowerCase());
  const Icon = roleIcon(look?.icon);
  const fill = roleFill(role, look?.color);
  return (
    <View style={[styles.roleDot, { backgroundColor: fill }]} accessible accessibilityLabel={role}>
      <Icon size={13} strokeWidth={2.5} color={onFill(fill)} />
    </View>
  );
}

/** One series: role, "A vs B", then Play, the score, or ♛ the winner. */
/**
 * One series (user decision 2026-12-14: the whole row is the button). Role, "A vs B" and one status
 * line; a row you can act on opens the match (▶), or for the admin the sheet to pick for someone (›).
 */
function SeriesRow({ series: s, divider, placeholder, onReadyFor, ...p }: ItemProps & { series: Series; divider: boolean; placeholder: { a: string; b: string }; onReadyFor?: () => void }) {
  const openMatch = useOpenMatch(p.reveal);
  const bestOf = s.winsNeeded > 1;
  const started = s.wins1 + s.wins2 > s.headStart1 + s.headStart2;
  const name = (id: number | null | undefined, label: string) => (
    <Text style={[s.winnerId != null && s.winnerId === id ? styles.amberBold : undefined, (id == null || (s.winnerId != null && s.winnerId !== id)) && styles.dim]} numberOfLines={1}>
      {s.winnerId != null && s.winnerId === id ? `♛ ${label}` : label}
    </Text>
  );
  const open = () =>
    openMatch({ leagueId: p.leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, !!p.ready?.[s.id]?.[0] && !!p.ready?.[s.id]?.[1]);
  const action = seriesAction(p.t, s, p.myId, p.isAdmin, p.verb !== null, p.ready);
  const canOpen = p.t.status === 'live' && s.winnerId == null && s.role != null;
  // Everyone sees who has picked in every open match; your own turn stands out.
  const yourTurn = action === 'ready';
  const done = s.winnerId != null;
  // A finished match: who won (and the series score), and a check at the end (user decision 2026-12-14).
  const result = done ? `${p.nameOf(s.winnerId)} won${bestOf ? ` ${Math.max(s.wins1, s.wins2)}–${Math.min(s.wins1, s.wins2)}` : ''}` : null;
  const isOn = !done && p.on.includes(s.id);
  // Someone else's match, which you can't act on: it opens to watch (owner 2026-12-19). The admin, who can
  // pick for a player without a login, watches one that's being played.
  const others = p.myId !== null && s.player1Id != null && s.player2Id != null && s.player1Id !== p.myId && s.player2Id !== p.myId;
  const watch = canOpen && others && (action === null || (action === 'open' && isOn));
  const charged = s.chargedBy != null ? `${s.chargedBy === p.myId ? 'You' : p.nameOf(s.chargedBy)} charged` : null;
  const said = result
    ?? (!canOpen || !p.done ? null : yourTurn ? 'Your turn to pick' : action === 'play' ? 'Both picked. Tap to play.' : readinessLine(s, p.ready, p.done, p.nameOf))
    ?? (isOn ? 'Playing now' : null);
  const line = [said, charged].filter(Boolean).join(' · ') || null;
  const tappable = action !== null || watch;
  const body = (
    <>
      <RoleDot role={s.role} roles={p.roles} />
      <View style={styles.rowText}>
        <Text numberOfLines={1}>
          {name(s.player1Id, placeholder.a)}
          <Text muted>{'  vs  '}</Text>
          {name(s.player2Id, placeholder.b)}
        </Text>
        {line && (
          <Text variant="small" muted={!yourTurn} color={yourTurn ? colors.text : undefined} style={yourTurn ? styles.turn : undefined} numberOfLines={1}>
            {line}
          </Text>
        )}
      </View>
      {!done && bestOf && (started || s.headStart2 > 0) && s.player1Id != null && (
        <Text fixed style={styles.score}>{`${s.wins1}–${s.wins2}`}</Text>
      )}
      {isOn && <PulseDot />}
      {done ? (
        <View style={styles.doneDot} accessibilityLabel="Played">
          <Check size={14} strokeWidth={3} color={colors.text} />
        </View>
      ) : watch ? (
        <Eye size={18} strokeWidth={iconStroke} color={colors.textMuted} />
      ) : action === 'play' ? (
        <View style={styles.playDot}>
          <Play size={12} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
        </View>
      ) : tappable ? (
        <ChevronRight size={18} strokeWidth={iconStroke} color={yourTurn ? colors.text : colors.textMuted} />
      ) : null}
    </>
  );
  if (!tappable) return <View style={[styles.row, divider && styles.divider]}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${placeholder.a} vs ${placeholder.b}${line ? `, ${line}` : ''}${isOn && said !== 'Playing now' ? ', playing now' : ''}. ${watch ? 'Watch it' : action === 'play' ? 'Play it' : 'Open'}`}
      onPress={!watch && action === 'open' && onReadyFor ? onReadyFor : open}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.rowPressed]}>
      {body}
    </Pressable>
  );
}

const NODE = 28;
/** The fight's part of a Your turn card on its side (tablets). */
const FIGHT_W = 320;

const styles = StyleSheet.create({
  root: { gap: space.lg },
  now: { gap: space.xs },
  nowRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  nowName: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, color: colors.text, letterSpacing: 0.4, flexShrink: 1 },
  nowBar: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden', marginTop: 2 },
  nowFill: { height: '100%', backgroundColor: colors.text },
  section: { gap: space.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.text, letterSpacing: 0.4 },
  swiperBox: { marginHorizontal: -space.edge },
  swiper: { paddingHorizontal: space.edge, gap: space.sm },
  swiperBoxIn: { marginHorizontal: 0 },
  swiperIn: { paddingHorizontal: 0 },
  matchSide: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg },
  fight: { gap: space.md },
  sidePanel: { flex: 1, justifyContent: 'center' },
  list: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, columnGap: space.md },
  match: { borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.surface, overflow: 'hidden', padding: space.md, gap: space.md },
  matchHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  duel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.sm },
  side: { alignItems: 'center', gap: 4, width: 110 },
  faceRing: { width: FACE, height: FACE },
  faceStub: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.surfaceRaised },
  badge: { position: 'absolute', right: 0, bottom: 0, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface },
  badgeOk: { backgroundColor: colors.accent },
  badgeNo: { backgroundColor: colors.surfaceRaised },
  sideName: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.text, letterSpacing: 0.4, marginTop: 4 },
  vs: { fontFamily: fonts.display, fontSize: 52, lineHeight: 54, color: colors.text, transform: [{ skewX: '-8deg' }] },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: space.xs },
  dotPage: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotOn: { width: 18, backgroundColor: colors.text },
  plainPlay: { height: 44, borderRadius: radius.control, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  others: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg, borderRadius: radius.card, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  played: { gap: space.sm, marginBottom: space.md },
  playedPressed: { opacity: 0.75 },
  playedHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  playedStage: { fontFamily: fonts.bold, flexShrink: 0 },
  playedWho: { flex: 1, textAlign: 'right' },
  step: { flexDirection: 'row', gap: space.md },
  rail: { width: NODE, alignItems: 'center' },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  nodeNow: { backgroundColor: colors.accent },
  nodeLater: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg },
  nodeCrown: { backgroundColor: colors.winner },
  nodeNo: { fontFamily: fonts.display, fontSize: 16, lineHeight: 18, color: colors.textMuted },
  nodeNoNow: { color: colors.onAccent },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: space.xs },
  lineDone: { backgroundColor: colors.textMuted },
  body: { flex: 1, paddingBottom: space.section },
  crownBody: { paddingBottom: 0, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: NODE },
  stageName: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.text, letterSpacing: 0.4, flexShrink: 1 },
  meta: { flex: 1, textAlign: 'right' },
  dim: { color: colors.textMuted },
  amber: { color: colors.winner },
  amberBold: { color: colors.winner, fontFamily: fonts.bold },
  bold: { fontFamily: fonts.bold },
  summary: { marginTop: 2 },
  open: { gap: space.sm, marginTop: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowPressed: { backgroundColor: colors.surfaceRaised },
  rowText: { flex: 1, gap: 3 },
  turn: { fontFamily: fonts.bold },
  doneDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  playDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  roleDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  roleSpacer: { width: 22 },
  score: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  pressed: { opacity: 0.8 },
});
