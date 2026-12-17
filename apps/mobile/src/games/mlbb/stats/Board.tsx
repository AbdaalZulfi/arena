import { form, winsToMoveUp, type PlayerLine, type Result, type StatsMatch, ordinal } from '@arena/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroInk } from '@/src/games/mlbb/HeroInk';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/** Ten squares, oldest first: amber for a win. */
export function FormSquares({ results, size, stretch }: { results: Result[]; size: number; stretch?: boolean }) {
  const wins = results.filter((r) => r === 'W').length;
  return (
    <View style={[styles.form, stretch && styles.stretch]} accessible accessibilityLabel={`Last ${results.length}: ${wins} wins`}>
      {results.map((r, i) => (
        <View key={i} style={[stretch ? styles.flex : { width: size }, { height: size }, r === 'W' ? styles.win : styles.loss]} />
      ))}
    </View>
  );
}

interface Props {
  rows: PlayerLine[];
  matches: StatsMatch[];
  /** The season's stored champion, when it has ended. */
  champion: number | null;
  nameOf: (id: number) => string;
  faceOf: (id: number) => Hero | null;
  roles: MlbbBootstrap['roles'];
  onOpen: (userId: number) => void;
  selectedId?: number | null;
}

/**
 * The top of Stats (PLAN.md 8.4, 2026-12-17): the leader big, their hero in ink behind, then one row
 * per player with what it takes to move up. Grows by one row per player.
 */
export function Board({ rows, matches, champion, nameOf, faceOf, roles, onOpen, selectedId }: Props) {
  const { size, desktop } = useLayout();
  const phone = size === 'phone';
  const [box, setBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const top = rows[0];
  if (!top || top.played === 0) return null;
  const rest = rows.slice(1).filter((r) => r.played > 0);
  const face = faceOf(top.userId);
  // Whole pixels, and only a real change: a re-layout by a hair keeps the same print (halftone() caches by size).
  const onBox = (e: LayoutChangeEvent) => {
    const width = Math.round(e.nativeEvent.layout.width);
    const height = Math.round(e.nativeEvent.layout.height);
    setBox((b) => (b.width === width && b.height === height ? b : { width, height }));
  };
  const leadName = nameOf(top.userId);

  return (
    <View style={[styles.board, phone && styles.boardPhone, desktop && styles.boardWide]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`1st, ${leadName}${champion === top.userId ? ', champion' : ''}, ${top.wins} wins ${top.losses} losses. Open ${leadName}'s stats`}
        onPress={() => onOpen(top.userId)}
        style={({ pressed }) => [styles.lead, desktop && styles.leadWide, (pressed || selectedId === top.userId) && styles.on]}>
        <View style={styles.leadPrint} onLayout={onBox}>
          {face?.hasPortrait && box.width > 0 && (
            <HeroInk heroId={face.id} width={box.width} height={box.height} ink={colors.text} focusY={0.2} fadeFrom={0.55} fadeSides={0.22} />
          )}
        </View>
        <View style={styles.leadText}>
          <Text style={styles.leadName} color={colors.winner}>
            ♛ <Text style={styles.leadName}>{leadName}</Text>
            {champion === top.userId ? <Text style={styles.leadName} color={colors.textMuted}> champion</Text> : null}
          </Text>
          <Text fixed style={[styles.record, phone && styles.recordPhone]} color={colors.winner}>
            {top.wins}–{top.losses}
          </Text>
          <View style={styles.formLine}>
            <FormSquares results={form(matches, top.userId, 10)} size={phone ? 14 : 16} />
            <Text variant="small" muted>
              last 10
            </Text>
          </View>
        </View>
      </Pressable>

      <View style={desktop ? styles.rowsWide : undefined}>
        {rest.map((r, i) => {
          const ahead = i === 0 ? top : rest[i - 1]!;
          const need = winsToMoveUp(matches, r.userId, ahead.userId);
          const name = nameOf(r.userId);
          const line = need > 0 ? `${need} ${need === 1 ? 'win' : 'wins'} over ${nameOf(ahead.userId)} takes ${ordinal(i + 1)}` : null;
          return (
            <Pressable
              key={r.userId}
              accessibilityRole="button"
              accessibilityLabel={`${ordinal(i + 2)}, ${name}, ${r.wins} wins ${r.losses} losses${line ? `. ${line}` : ''}. Open ${name}'s stats`}
              onPress={() => onOpen(r.userId)}
              style={({ pressed }) => [styles.row, (i > 0 || !desktop) && styles.divider, phone && styles.rowPhone, (pressed || selectedId === r.userId) && styles.on]}>
              <Text fixed style={styles.place} color={colors.textMuted}>
                {i + 2}
              </Text>
              <PlayerFace name={name} hero={faceOf(r.userId)} roles={roles} size={phone ? 52 : 60} />
              <View style={styles.flex}>
                <View style={styles.nameLine}>
                  <Text style={styles.name} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text fixed style={[styles.small, phone && styles.smallPhone]}>
                    {r.wins}–{r.losses}
                  </Text>
                </View>
                {line && (
                  <Text muted numberOfLines={1} style={phone ? styles.linePhone : undefined}>
                    <Text style={styles.bold}>{need} {need === 1 ? 'win' : 'wins'}</Text>
                    {` over ${nameOf(ahead.userId)} takes ${ordinal(i + 1)}`}
                  </Text>
                )}
                <View style={styles.rowForm}>
                  <FormSquares results={form(matches, r.userId, 10)} size={phone ? 8 : 11} stretch={phone} />
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, overflow: 'hidden' },
  boardPhone: { borderRadius: 0, borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: 0, marginHorizontal: -space.edge },
  boardWide: { flexDirection: 'row' },
  lead: { minHeight: 290, justifyContent: 'flex-end' },
  leadWide: { flex: 1, minHeight: 300 },
  on: { backgroundColor: colors.surfaceRaised },
  leadPrint: { position: 'absolute', right: 0, top: 0, bottom: 30, width: '64%' },
  leadText: { padding: 24, paddingTop: 40 },
  leadName: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  record: { fontFamily: fonts.display, fontSize: 132, lineHeight: 120, paddingTop: 14, letterSpacing: -2, color: colors.winner },
  recordPhone: { fontSize: 112, lineHeight: 102 },
  formLine: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  form: { flexDirection: 'row', gap: 4 },
  stretch: { alignSelf: 'stretch' },
  win: { backgroundColor: colors.winner },
  loss: { backgroundColor: colors.track },
  rowsWide: { flex: 1.15, borderLeftWidth: 1, borderLeftColor: colors.border, justifyContent: 'space-around' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: 24, paddingVertical: 18, flex: 1 },
  rowPhone: { gap: space.md, paddingHorizontal: space.edge, paddingVertical: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  place: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, width: 24, paddingTop: 4 },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  name: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, flex: 1 },
  small: { fontFamily: fonts.display, fontSize: 40, lineHeight: 38, color: colors.text, paddingTop: 4 },
  smallPhone: { fontSize: 32, lineHeight: 30 },
  linePhone: { fontSize: 14 },
  bold: { fontFamily: fonts.bold, color: colors.text },
  rowForm: { marginTop: space.sm },
  flex: { flex: 1 },
});
