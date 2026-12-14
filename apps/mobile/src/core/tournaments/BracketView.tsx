import { useRouter } from 'expo-router';
import { Check, ChevronDown, ChevronRight, Crown, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { readinessLine, seriesAction, useReadiness, type Readiness } from '@/src/core/tournaments/readiness';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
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
}

type State = 'done' | 'now' | 'later';

interface Stage {
  key: string;
  name: string;
  /** Right of the name: "2 of 6 played", "Best of 3". */
  meta: string;
  series: Series[];
  /** The qualifier and round robin show their table. */
  withTable?: string;
  /** Collapsed: one line saying what it is or how it ended. */
  summary: string;
}

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/**
 * The road to the title (user decision 2026-12-14: the old bracket was confusing). One rail in the
 * order things are played: the qualifier (or the round robin), each rung, the final, then the crown.
 * Only the stage being played is open; the rest are one line each and open on a tap. Empty slots say
 * who will fill them ("3rd place", "Rung 1 winner") instead of "To be decided".
 */
export function BracketView({ tournament: t, leagueId, nameOf, roles, myId, isAdmin, gameId }: Props) {
  const stages = buildStages(t, nameOf);
  const firstOpen = stages.findIndex((s) => s.series.some((x) => x.winnerId == null));
  const stateOf = (i: number): State => (firstOpen === -1 || i < firstOpen ? 'done' : i === firstOpen && t.status === 'live' ? 'now' : 'later');
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const { ready, step } = useReadiness(gameId, leagueId, t.status === 'live' ? t.id : null);
  const p = { t, leagueId, nameOf, roles, myId, isAdmin, ready, verb: step?.verb ?? null, done: step?.done ?? null };
  const champion = t.championUserId;

  return (
    <View>
      {stages.map((stage, i) => {
        const state = stateOf(i);
        const open = toggled[stage.key] ?? state === 'now';
        return (
          <View key={stage.key} style={styles.step}>
            <Rail state={state} index={i + 1} last={false} />
            <View style={styles.body}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`${stage.name}, ${stage.meta}${state === 'now' ? ', playing now' : state === 'done' ? ', done' : ''}`}
                onPress={() => setToggled((m) => ({ ...m, [stage.key]: !open }))}
                style={styles.head}>
                <Text fixed style={[styles.stageName, state === 'later' && styles.dim]} numberOfLines={1}>
                  {stage.name}
                </Text>
                <Text variant="small" muted style={styles.meta} numberOfLines={1}>
                  {stage.meta}
                </Text>
                {open ? (
                  <ChevronDown size={16} strokeWidth={iconStroke} color={colors.textMuted} />
                ) : (
                  <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
                )}
              </Pressable>
              {open ? (
                <View style={styles.open}>
                  <View style={styles.card}>
                    {stage.series.map((s, j) => (
                      <SeriesRow key={s.id} series={s} divider={j > 0} placeholder={placeholders(t, s, nameOf)} {...p} />
                    ))}
                  </View>
                  {stage.withTable && <Table t={t} stage={stage.withTable} nameOf={nameOf} />}
                </View>
              ) : (
                <Text variant="small" muted numberOfLines={1} style={styles.summary}>
                  {stage.summary}
                </Text>
              )}
            </View>
          </View>
        );
      })}

      {/* The crown at the end of the road. */}
      <View style={styles.step}>
        <View style={styles.rail}>
          <View style={[styles.node, champion ? styles.nodeCrown : styles.nodeLater]}>
            <Crown size={14} strokeWidth={2.5} color={champion ? colors.bg : colors.textMuted} fill={champion ? colors.bg : 'transparent'} />
          </View>
        </View>
        <View style={[styles.body, styles.crownBody]}>
          <Text fixed style={[styles.stageName, champion ? styles.amber : styles.dim]} numberOfLines={1}>
            {champion ? `♛ ${nameOf(champion)}` : 'The title'}
          </Text>
          <Text variant="small" muted numberOfLines={1}>
            {champion ? `Took ${t.title}` : `Win the final, take ${t.title}`}
          </Text>
        </View>
      </View>
    </View>
  );
}

function buildStages(t: Tournament, nameOf: (id: number | null | undefined) => string): Stage[] {
  const out: Stage[] = [];
  const played = (list: Series[]) => list.filter((s) => s.winnerId != null).length;
  const group = t.series.filter((s) => s.stage === 'qualifier' || s.stage === 'round_robin');
  if (group.length > 0) {
    const stage = group[0].stage;
    const top = table(t, [stage]);
    const done = played(group) === group.length;
    out.push({
      key: stage,
      name: stage === 'qualifier' ? 'Qualifier' : 'Round robin',
      meta: `${played(group)} of ${group.length} played`,
      series: group,
      withTable: stage,
      summary: done
        ? stage === 'qualifier'
          ? `Seeds: ${top.map((r) => nameOf(r.userId)).join(', ')}`
          : `${nameOf(top[0]?.userId)} topped the table`
        : stage === 'qualifier'
          ? 'Everyone plays everyone. It sets the seeds.'
          : 'Everyone plays everyone. Top of the table wins.',
    });
  }
  const rungs = t.series.filter((s) => s.stage === 'climb');
  rungs.forEach((s, i) => {
    const final = i === rungs.length - 1;
    const ph = placeholders(t, s, nameOf);
    out.push({
      key: `rung-${s.id}`,
      name: final ? 'The final' : `Rung ${i + 1}`,
      meta: `Best of ${s.winsNeeded * 2 - 1}`,
      series: [s],
      summary: s.winnerId != null ? `♛ ${nameOf(s.winnerId)} won ${Math.max(s.wins1, s.wins2)}–${Math.min(s.wins1, s.wins2)}` : `${ph.a} vs ${ph.b}${s.headStart2 > 0 ? ', 1–0 up' : ''}`,
    });
  });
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

/** Who plays in each slot, or who will: "3rd place", "Rung 1 winner" (matches TournamentEngine.progress). */
function placeholders(t: Tournament, s: Series, nameOf: (id: number | null | undefined) => string): { a: string; b: string } {
  const named = (id: number | null | undefined, fallback: string) => (id != null ? nameOf(id) : fallback);
  if (s.stage !== 'climb') return { a: named(s.player1Id, 'To come'), b: named(s.player2Id, 'To come') };
  const rungs = t.series.filter((x) => x.stage === 'climb');
  const j = rungs.findIndex((x) => x.id === s.id);
  const k = rungs.length + 1; // seeds on the ladder
  return {
    a: named(s.player1Id, j === 0 ? `${ordinal(k)} place` : `Rung ${j} winner`),
    b: named(s.player2Id, `${ordinal(k - 1 - j)} place`),
  };
}

function Rail({ state, index }: { state: State; index: number; last: boolean }) {
  return (
    <View style={styles.rail}>
      <View style={[styles.node, state === 'done' ? styles.nodeDone : state === 'now' ? styles.nodeNow : styles.nodeLater]}>
        {state === 'done' ? (
          <Check size={14} strokeWidth={3} color={colors.text} />
        ) : (
          <Text fixed style={[styles.nodeNo, state === 'now' && styles.nodeNoNow]}>
            {index}
          </Text>
        )}
      </View>
      <View style={[styles.line, state === 'done' && styles.lineDone]} />
    </View>
  );
}

interface ItemProps {
  t: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  roles: RoleLook[];
  myId: number | null;
  isAdmin: boolean;
  ready: Readiness;
  /** The module's step: "Pick" and "picked" (null: none, play straight away). */
  verb: string | null;
  done: string | null;
}

function RoleDot({ role, roles }: { role: string | null | undefined; roles: RoleLook[] }) {
  if (!role) return <View style={styles.roleSpacer} />;
  const look = roles.find((r) => r.name.toLowerCase() === role.toLowerCase());
  const Icon = roleIcon(look?.icon);
  return (
    <View style={[styles.roleDot, { backgroundColor: roleFill(role, look?.color) }]} accessible accessibilityLabel={role}>
      <Icon size={13} strokeWidth={2.5} color="#FFFFFF" />
    </View>
  );
}

/** One series: role, "A vs B", then Play, the score, or ♛ the winner. */
/**
 * One series (user decision 2026-12-14: the whole row is the button). Role, "A vs B" and one status
 * line; a row you can act on opens the pick page or the match, with › (pick) or ▶ (play) at the end.
 */
function SeriesRow({ series: s, divider, placeholder, ...p }: ItemProps & { series: Series; divider: boolean; placeholder: { a: string; b: string } }) {
  const router = useRouter();
  const bestOf = s.winsNeeded > 1;
  const started = s.wins1 + s.wins2 > s.headStart1 + s.headStart2;
  const name = (id: number | null | undefined, label: string) => (
    <Text style={[s.winnerId != null && s.winnerId === id ? styles.amberBold : undefined, id == null && styles.dim]} numberOfLines={1}>
      {s.winnerId != null && s.winnerId === id ? `♛ ${label}` : label}
    </Text>
  );
  const open = () =>
    router.push({
      pathname: '/face-off',
      params: { leagueId: String(p.leagueId), role: s.role ?? '', left: String(s.player1Id), right: String(s.player2Id), series: String(s.id) },
    });
  const action = seriesAction(p.t, s, p.myId, p.isAdmin, p.verb !== null, p.ready);
  const openMatch = p.t.status === 'live' && s.winnerId == null && s.role != null;
  // Everyone sees who has picked in every open match; your own turn stands out.
  const yourTurn = action === 'ready';
  const line = !openMatch || !p.done ? null : yourTurn ? 'Your turn to pick' : action === 'play' ? 'Both picked. Tap to play.' : readinessLine(s, p.ready, p.done, p.nameOf);
  const tappable = action !== null;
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
      {bestOf && (started || s.winnerId != null || s.headStart2 > 0) && s.player1Id != null && (
        <Text fixed style={styles.score}>{`${s.wins1}–${s.wins2}`}</Text>
      )}
      {action === 'play' ? (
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
      accessibilityLabel={`${placeholder.a} vs ${placeholder.b}${line ? `, ${line}` : ''}. ${action === 'play' ? 'Play it' : 'Open'}`}
      onPress={open}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.rowPressed]}>
      {body}
    </Pressable>
  );
}

/**
 * The standings as a small chart (user decision 2026-12-14: no plain score table). One row per
 * player in table order: place, name, one dot per game in playing order (filled won, ring lost,
 * faint still to play) and the record. Text and marks in text colours only: amber is for the winner.
 */
function Table({ t, stage, nameOf }: { t: Tournament; stage: string; nameOf: (id: number | null | undefined) => string }) {
  const rows = table(t, [stage]);
  const games = t.series.filter((x) => x.stage === stage);
  return (
    <View style={styles.standings}>
      <Text variant="small" muted>
        {stage === 'qualifier' ? 'Seeds so far' : 'Standings'}
      </Text>
      <View style={styles.card}>
        {rows.map((r, i) => {
          const mine = games.filter((g) => g.player1Id === r.userId || g.player2Id === r.userId);
          const left = mine.filter((g) => g.winnerId == null).length;
          return (
            <View key={r.userId} style={[styles.standRow, i > 0 && styles.divider]} accessible
              accessibilityLabel={`${ordinal(i + 1)}, ${nameOf(r.userId)}, ${r.wins} won, ${r.losses} lost${left ? `, ${left} to play` : ''}`}>
              <Text fixed style={styles.pos}>
                {i + 1}
              </Text>
              <Text style={styles.standName} numberOfLines={1}>
                {nameOf(r.userId)}
              </Text>
              <View style={styles.track}>
                {mine.map((g) => (
                  <View key={g.id} style={[styles.pip, g.winnerId == null ? styles.pipLeft : g.winnerId === r.userId ? styles.pipWon : styles.pipLost]} />
                ))}
              </View>
              <Text numeric muted style={styles.record}>{`${r.wins}–${r.losses}`}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const NODE = 28;

const styles = StyleSheet.create({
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
  summary: { marginTop: 2 },
  open: { gap: space.sm, marginTop: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowPressed: { backgroundColor: colors.surfaceRaised },
  rowText: { flex: 1, gap: 3 },
  turn: { fontFamily: fonts.bold },
  playDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  roleDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  roleSpacer: { width: 22 },
  score: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  pressed: { opacity: 0.8 },
  standings: { gap: space.xs },
  standRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  standName: { flex: 1 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pip: { width: 12, height: 12, borderRadius: 6 },
  pipWon: { backgroundColor: colors.text },
  pipLost: { borderWidth: 2, borderColor: colors.textMuted },
  pipLeft: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 3, backgroundColor: colors.border },
  record: { minWidth: 32, textAlign: 'right' },
  pos: { width: 16, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
});
