import { ordinal } from '@arena/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { playable, seriesLabel, type Series, type TableRow } from '@/src/core/tournaments/api';
import { feedsOf, inWords, shapeOf, stakes, type Feed } from '@/src/core/tournaments/knockout';
import { FirstRoundCard, StepCard, type PictureProps } from '@/src/core/tournaments/Step';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { Text } from '@/src/ui/Text';

const GAP = 16;
const SLOT = 34;
const NODE = SLOT * 2 + 3;
/** A match's name over it. */
const LABEL = 20;
const HEAD = 46;

/**
 * Double elimination on one screen (owner 2027-01-02; it was five tall cards to scroll through): the upper
 * bracket over the lower one, the grand final on the right between them. A solid line is a winner moving
 * on, a dashed one a loser dropping down. Under it, each match still to come in words.
 */
export function DoubleElimTree({ games, rows, ...p }: PictureProps & {
  /** The group stage's games and its table, first to last. */
  games: Series[];
  rows: TableRow[];
}) {
  const { tournament: t, nameOf, live, width: W, canOpen, onMatch } = p;
  const shape = shapeOf(t);
  const { grand, upperFinal: uf, semis, lowerFinal: lf, lowerFirst: l1 } = shape;
  // Two players: the grand final is all there is.
  if (!grand) return null;
  if (!uf || !lf || semis.length === 0) return <StepCard {...p} series={grand} />;

  const feeds = feedsOf(shape);
  const col = (W - GAP * 2) / 3;
  const x = (c: number) => c * (col + GAP);
  const row = LABEL + NODE + GAP;
  const upperH = HEAD + row * semis.length;
  const lowerTop = upperH + space.sm;
  const height = lowerTop + HEAD + LABEL + NODE;
  const at = new Map<number, { left: number; top: number }>();
  semis.forEach((s, i) => at.set(s.id, { left: x(0), top: HEAD + i * row }));
  at.set(uf.id, { left: x(1), top: HEAD + (row * (semis.length - 1)) / 2 });
  if (l1) at.set(l1.id, { left: x(0), top: lowerTop + HEAD });
  at.set(lf.id, { left: x(1), top: lowerTop + HEAD });
  at.set(grand.id, { left: x(2), top: (at.get(uf.id)!.top + at.get(lf.id)!.top) / 2 });

  const mid = (s: Series) => at.get(s.id)!.top + LABEL + NODE / 2;
  const slotOf = (s: Series, from: Series) => at.get(s.id)!.top + LABEL + (feeds.get(s.id)![0] && 'won' in feeds.get(s.id)![0] && (feeds.get(s.id)![0] as { won: Series }).won.id === from.id ? SLOT / 2 : SLOT * 1.5 + 2);
  const ups: [Series, Series][] = [...semis.map((s): [Series, Series] => [s, uf]), ...(l1 ? [[l1, lf] as [Series, Series]] : []), [uf, grand], [lf, grand]];
  const up = (a: Series, b: Series) => {
    const [x1, x2] = [at.get(a.id)!.left + col, at.get(b.id)!.left];
    return `M${x1} ${mid(a)} H${x1 + GAP / 2} V${slotOf(b, a)} H${x2}`;
  };
  // Losers drop on the right of the card above, clear of the names of the matches.
  const fallX = (c: number) => x(c) + col - 12;
  const foot = (s: Series) => at.get(s.id)!.top + LABEL + NODE;
  const downs = l1
    ? [...semis.map((s, i) => `M${fallX(0)} ${foot(s)} V${semis[i + 1] ? at.get(semis[i + 1]!.id)!.top + LABEL : at.get(l1.id)!.top + LABEL}`), `M${fallX(1)} ${foot(uf)} V${at.get(lf.id)!.top + LABEL}`]
    : [`M${x(0) + col / 2} ${foot(semis[0]!)} V${mid(lf)} H${x(1)}`, `M${fallX(1)} ${foot(uf)} V${at.get(lf.id)!.top + LABEL}`];

  const groupDone = games.every((s) => s.winnerId != null);
  const started = games.some((s) => s.winnerId != null);
  const slot = (id: number | null | undefined, f: Feed): { label: string; firm: boolean } => {
    if (id != null) return { label: nameOf(id), firm: true };
    if ('seed' in f) {
      const holder = started && !groupDone ? rows[f.seed - 1]?.userId : undefined;
      return { label: holder != null ? `${ordinal(f.seed)}: ${nameOf(holder)}` : `${ordinal(f.seed)} place`, firm: false };
    }
    return { label: 'won' in f ? 'Winner' : 'Loser', firm: false };
  };
  const all = [...semis, uf, ...(l1 ? [l1] : []), lf, grand];
  // What's on now is said at the top, unless one from each bracket is.
  const on = all.filter((s) => playable(t, s));
  const apart = on.some((s) => s.stage !== on[0]!.stage);
  const later = all.filter((s) => t.status === 'live' && s.winnerId == null && (apart || !playable(t, s))).sort((a, b) => a.round - b.round);

  return (
    <View style={styles.root}>
      <View style={{ width: W, height }}>
        <Svg style={StyleSheet.absoluteFill} width={W} height={height} pointerEvents="none">
          {downs.map((d) => <Path key={d} d={d} fill="none" stroke={colors.textMuted} strokeWidth={1.5} strokeDasharray={[3, 5]} />)}
          {ups.map(([a, b]) => {
            const won = t.championUserId != null && a.winnerId === t.championUserId;
            return <Path key={a.id} d={up(a, b)} fill="none" stroke={won ? colors.winner : a.winnerId != null ? colors.text : colors.track} strokeWidth={won ? 2.5 : 2} />;
          })}
        </Svg>
        <Head title="Upper bracket" note="Lose and you drop down" top={0} width={col * 2 + GAP} />
        <Head title="Lower bracket" note="Lose here and you're out" top={lowerTop} width={col * 2 + GAP} />
        {all.map((s) => {
          const now = playable(t, s);
          const decided = s.winnerId != null;
          const [f1, f2] = feeds.get(s.id)!;
          const sides = [{ id: s.player1Id, wins: s.wins1, ...slot(s.player1Id, f1) }, { id: s.player2Id, wins: s.wins2, ...slot(s.player2Id, f2) }];
          return (
            <Pressable key={s.id} disabled={!canOpen(s)} onPress={() => onMatch(s)} accessibilityRole={canOpen(s) ? 'button' : 'text'}
              accessibilityLabel={`${seriesLabel(t, s)}. ${sides.map((x) => x.label).join(' vs ')}${now || decided ? `, ${s.wins1}–${s.wins2}` : ''}. ${decided ? `${nameOf(s.winnerId)} won.` : stakes(t, s, nameOf)}`}
              style={({ pressed }) => [styles.at, { ...at.get(s.id)!, width: col }, pressed && styles.pressed]}>
              <View style={styles.label}>
                {now && live.includes(s.id) && <PulseDot />}
                <Text variant="small" muted={!now} numberOfLines={1}>{seriesLabel(t, s)}</Text>
              </View>
              <View style={[styles.node, now && styles.nodeNow]}>
                {sides.map((side, i) => {
                  const won = decided && s.winnerId === side.id;
                  return (
                    <View key={i} style={[styles.slot, i > 0 && styles.under, decided && !won && styles.faint]}>
                      <Text fixed={side.firm} variant={side.firm ? undefined : 'small'} muted={!side.firm} style={[styles.flex, side.firm && styles.name]} color={won ? colors.winner : undefined} numberOfLines={1}>{side.label}</Text>
                      {(now || decided) && <Text fixed style={styles.name} color={won ? colors.winner : undefined}>{side.wins}</Text>}
                    </View>
                  );
                })}
              </View>
            </Pressable>
          );
        })}
      </View>

      {later.length > 0 && (
        <View style={styles.list}>
          {later.map((s, i) => (
            <View key={s.id} style={[styles.line, i > 0 && styles.divider]}>
              <Text variant="label">{seriesLabel(t, s)}</Text>
              <Text variant="small" muted>{stakes(t, s, nameOf)}</Text>
            </View>
          ))}
        </View>
      )}
      <FirstRoundCard {...p} games={games} rows={rows} title="Group stage" words={`It decides who starts where. First place goes straight to ${semis.length > 1 ? inWords(t, semis[0]!) : inWords(t, uf)}.`} />
    </View>
  );
}

function Head({ title, note, top, width }: { title: string; note: string; top: number; width: number }) {
  return (
    <View style={[styles.at, { left: 0, top, width }]} accessibilityRole="header">
      <Text variant="label" style={styles.over}>{title}</Text>
      <Text variant="small" muted style={styles.over} numberOfLines={1}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  at: { position: 'absolute' },
  flex: { flex: 1, minWidth: 0 },
  // Words a line passes behind.
  over: { alignSelf: 'flex-start', paddingRight: space.sm, backgroundColor: colors.bg },
  label: { height: LABEL, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: colors.bg },
  node: { height: NODE, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  nodeNow: { borderColor: colors.text },
  pressed: { opacity: 0.8 },
  slot: { height: SLOT, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm },
  under: { borderTopWidth: 1, borderTopColor: colors.border },
  faint: { opacity: 0.5 },
  name: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22, letterSpacing: 0.3 },
  list: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  line: { gap: 1, paddingHorizontal: space.md, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
