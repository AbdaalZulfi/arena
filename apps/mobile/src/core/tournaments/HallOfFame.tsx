import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Trophy } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { month, type TitleHold, type Tournament } from '@/src/core/tournaments/api';
import { colors, fonts, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { settable } from '@/src/ui/press/press';
import { WoodType } from '@/src/ui/press/WoodType';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

interface Member {
  userId: number;
  name: string;
  active: boolean;
}

interface Props {
  members: Member[];
  holds: TitleHold[];
  tournaments: Tournament[];
  myId: number | null;
  /**
   * Tablets and desktops (PLAN.md 8, 2026-12-17): how wide the wall is (a desktop's column), and split:
   * the King's print on the left, the rest beside it (tablets, under the tournament card).
   */
  width?: number;
  split?: boolean;
}

interface Legend extends Member {
  wins: number;
  holding: number;
  /** When they last won one (0: never). */
  lastWin: number;
  played: number;
  /** Who took the last title this player lost. */
  lostTo: number | null;
}

/** The hall is as wide as a phone, also on a big screen. */
const WALL = 560;
const SPLIT_GAP = 32;

/**
 * The Hall of Fame (redesigned 2026-12-16, user: "messy, too much space"): a wall, not a stack of
 * cards. The King's name in gold across the page and nothing else (owner 2026-12-19: no hero's face, since
 * nobody plays one hero, and no photo either: "just the name is fine"); every title with who holds it (tap:
 * everyone who ever did); and one line for each player with empty hands. Everyone has one place on it.
 * **There is a King only when one player has won more titles than everyone else** (owner 2026-12-19: "how
 * is somebody a king if he has one title and another player also has one?"): level at the top, the throne
 * is empty and the page says who is level.
 * Only titles: a season isn't an event, its champion is in Stats (user decision 2026-12-16).
 */
export function HallOfFame({ members, holds, tournaments, myId, width: fixed, split }: Props) {
  const { width: screen } = useWindowDimensions();
  const sheet = useRef<BottomSheetModal>(null);
  const [titleId, setTitleId] = useState<number | null>(null);
  const width = fixed ?? Math.min(screen - space.edge * 2, WALL);
  // Split: two columns with a gutter between; the King's print is as wide as one.
  const print = split ? (width - SPLIT_GAP) / 2 : width;
  const nameOf = (id: number | null | undefined) => members.find((m) => m.userId === id)?.name ?? 'A player';

  const finished = tournaments.filter((t) => t.status === 'finished');
  const held = holds.filter((h) => !h.until);

  const legends: Legend[] = members
    .filter((m) => m.active)
    .map((m) => {
      const lost = holds
        .filter((h) => h.userId === m.userId && h.until)
        .sort((a, b) => Date.parse(b.until!) - Date.parse(a.until!))[0];
      return {
        ...m,
        wins: finished.filter((t) => t.championUserId === m.userId).length,
        holding: held.filter((h) => h.userId === m.userId).length,
        lastWin: Math.max(0, ...finished.filter((t) => t.championUserId === m.userId).map((t) => Date.parse(t.endedAt ?? t.createdAt))),
        played: finished.filter((t) => t.entries.some((e) => e.userId === m.userId)).length,
        lostTo: (lost && holds.find((h) => h.titleId === lost.titleId && h.since === lost.until && h.userId !== m.userId)?.userId) ?? null,
      };
    })
    // Most titles won first; on the same number, most held now, then the last one to win (the order of the lists).
    .sort((a, b) => b.wins - a.wins || b.holding - a.holding || b.lastWin - a.lastWin);

  const most = legends[0]?.wins ?? 0;
  if (most === 0) return <EmptyState icon={Trophy} title="The hall is empty" body="Win a tournament and you're the first King." />;
  // The King has won more than anyone else. Level at the top: nobody is, and the throne is empty.
  const level = legends.filter((l) => l.wins === most);
  const king = level.length === 1 ? level[0]! : null;
  const empty = legends.filter((l) => l !== king && l.holding === 0);
  const titles = (n: number) => `${n} ${n === 1 ? 'title' : 'titles'}`;
  const names = level.map((l) => l.name);
  const levelNames = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');

  const reign = king
    ? [`${titles(king.wins)} won`, king.holding > 0 && king.holding !== king.wins && `${king.holding} held now`].filter(Boolean).join(', ')
    : `${levelNames}: ${titles(most)} each`;

  // Only you see how far the throne is.
  const me = legends.find((l) => l.userId === myId);
  const away = me ? most - me.wins + 1 : 0;
  const chase = !me ? null : me === king ? 'Yours until somebody wins more.' : `${away} more ${away === 1 ? 'title' : 'titles'} and the throne is yours.`;
  const headline = king ? king.name : 'No King';

  const open = (id: number) => {
    setTitleId(id);
    sheet.current?.present();
  };
  const lineage = holds.filter((h) => h.titleId === titleId).sort((a, b) => Date.parse(b.since) - Date.parse(a.since));

  const walls = (
    <>
      {held.length > 0 && (
        <Wall title="Titles">
          {held.map((h) => (
            <Line key={h.titleId} left={h.title} right={nameOf(h.userId)} onPress={() => open(h.titleId)}
              label={`${h.title}, held by ${nameOf(h.userId)}. Everyone who held it`} />
          ))}
        </Wall>
      )}

      {empty.length > 0 && (
        <Wall title="Empty-handed">
          {empty.map((l) => (
            <View key={l.userId} style={styles.line} accessible accessibilityLabel={`${l.name}. ${roast(l, nameOf)}`}>
              <Text fixed style={[styles.entry, styles.nobody]} numberOfLines={1}>{l.name}</Text>
              <Text variant="label" muted style={styles.roast} numberOfLines={1}>{roast(l, nameOf)}</Text>
            </View>
          ))}
        </Wall>
      )}

      <Sheet ref={sheet} title={lineage[0]?.title ?? 'Title'}>
        <View>
          {lineage.map((h, i) => (
            <View key={h.since} style={[styles.past, i > 0 && styles.rule]} accessible>
              <View style={styles.flex}>
                <Text style={styles.bold} color={h.until ? colors.text : colors.winner}>{`${h.until ? '' : '♛ '}${nameOf(h.userId)}`}</Text>
                <Text variant="small" muted>{h.until ? (month(h.since) === month(h.until) ? month(h.since) : `${month(h.since)} to ${month(h.until)}`) : `Since ${month(h.since)}`}</Text>
              </View>
              {h.defences > 0 && <Text variant="label" muted>{`${h.defences} ${h.defences === 1 ? 'defence' : 'defences'}`}</Text>}
            </View>
          ))}
        </View>
      </Sheet>
    </>
  );
  // Gold is the King's; an empty throne is set in the page's own ink.
  const portrait = settable(headline) ? <WoodType text={headline} width={print} ink={king ? colors.winner : colors.textMuted} maxHeight={220} /> : (
    <Text fixed style={[styles.plainName, !king && styles.nobody]}>{headline}</Text>
  );
  const crown = (
    <>
      <View style={styles.reign}>
        {king ? <Text style={styles.bold} color={colors.winner}>♛ The King</Text> : <Text style={styles.bold}>The throne is empty</Text>}
        <Text muted style={styles.reignLine} numberOfLines={1}>{reign}</Text>
      </View>
      {chase && <Text style={styles.chase}>{chase}</Text>}
    </>
  );

  // Tablets: the print on the left, the King's line, the titles and the empty-handed on the right.
  if (split) {
    return (
      <View style={[styles.split, { width }]}>
        <View style={{ width: print }} accessible accessibilityLabel={king ? `The King: ${king.name}` : 'No King'}>{portrait}</View>
        <View style={[styles.wallSide, { width: print }]}>
          <View accessible accessibilityLabel={`${reign}. ${chase ?? ''}`}>{crown}</View>
          {walls}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wall, { width }]}>
      <View accessible accessibilityLabel={`${king ? `The King: ${king.name}` : 'No King, the throne is empty'}. ${reign}. ${chase ?? ''}`}>
        {portrait}
        {crown}
      </View>
      {walls}
    </View>
  );
}

/**
 * One line from the record, so people go and take a title (user decision 2026-12-14). Picked by player,
 * so it stays the same between visits.
 */
function roast(l: Legend, nameOf: (id: number) => string): string {
  const pick = (lines: string[]) => lines[l.userId % lines.length]!;
  if (l.lostTo) return pick([`Dethroned by ${nameOf(l.lostTo)}.`, `${nameOf(l.lostTo)} took the crown.`, `Lost it to ${nameOf(l.lostTo)}.`]);
  if (l.wins > 0) return pick(['Used to be somebody.', 'Washed former champ.', 'Former champ, now nobody.']);
  if (l.played > 0) return pick([`${l.played} played, 0 crowns.`, 'Participation award winner.', 'Shows up, loses, goes home.']);
  return pick(['Zero titles. Zero excuses.', "Hasn't even tried.", 'Professional spectator.']);
}

function Wall({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text variant="label" muted accessibilityRole="header" style={styles.head}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** What was won on the left, who won it on the right, like names cut into a wall. */
function Line({ left, right, label, onPress }: { left: string; right: string; label: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={label} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <Text fixed style={[styles.entry, styles.flex]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {left}
      </Text>
      <Text fixed style={[styles.entry, styles.winner]} numberOfLines={1}>
        {right}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wall: { alignSelf: 'center', gap: 36 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: SPLIT_GAP },
  wallSide: { gap: 36 },
  plainName: { fontFamily: fonts.extraBold, fontSize: 56, lineHeight: 64, color: colors.winner },
  reign: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingTop: space.md },
  reignLine: { flexShrink: 1 },
  chase: { paddingTop: space.xs },
  bold: { fontFamily: fonts.bold },
  head: { paddingBottom: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 52, borderTopWidth: 1, borderTopColor: colors.border },
  rule: { borderTopWidth: 1, borderTopColor: colors.border },
  entry: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.text, letterSpacing: 0.5 },
  winner: { color: colors.winner },
  nobody: { color: colors.textMuted },
  roast: { flex: 1, textAlign: 'right' },
  past: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
});
