import { ArrowDown, Coins, ArrowUp, ArrowUpDown, Ban, ChessKnight, ChevronsUp, Crown, Dices, Flag, HeartCrack, ShieldAlert, Swords, Users, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BOUNTY, bountyRounds, HILL_WINS, ladderRounds, LAST_STEP, type Tournament } from '@/src/core/tournaments/api';
import { LIVES_ROUNDS } from '@/src/core/tournaments/story';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

type Rule = [icon: LucideIcon, name: string, says: string];

const TIMES = ['', 'once', 'twice', '3 times'];

/** A type's rules, a few at most, in the order they come up. Players can still join until it starts, so what depends on how many are in waits for that. */
function rulesOf(t: Tournament): Rule[] {
  const started = t.series.length > 0;
  // A Climb played before 2027-01-02 had other rules, which nobody plays by any more.
  if (t.format === 'climb' && t.series.some((s) => s.stage === 'climb')) return [];
  const n = t.entries.length;
  const meet = (times: number) => (started ? `Everyone plays everyone ${TIMES[times]}.` : 'Everyone plays everyone.');
  const top4 = started && n > 4 ? ' The top 4 go through.' : '';
  // Two players have no bracket: one match settles it.
  if (started && n === 2 && t.format === 'double_elim') {
    return [[Swords, 'One match', 'Best of 5: first to win 3 games takes the title.']];
  }
  switch (t.format) {
    case 'lucky_lives':
      return [
        [Dices, 'Roll for lives', 'You start with 10. Roll three dice: a sword adds a life, a skull takes one, a 0 does nothing.'],
        [Swords, 'Play', 'Each round, everyone still in plays everyone once.'],
        [HeartCrack, 'Lose lives', 'Every time you die in a game, you lose a life. Even if you win it. Lose the game and it\'s always at least 1.'],
        [ShieldAlert, 'Rounds 4 and 5', 'Losing a game now costs at least 2 lives.'],
        [Users, 'Going out', 'No lives left and you\'re out. Your last life only goes when you lose a game.'],
        [Crown, 'Win the title', `Be the last one in, or have the most lives after round ${LIVES_ROUNDS}. If two are level, they play one more game.`],
      ];
    case 'king_of_the_hill':
      return [
        [Swords, 'First round', 'Everyone plays everyone once. The best one is the first king.'],
        [Users, 'The line', 'Everyone else lines up. The first in line plays the king.'],
        [ArrowUp, 'Beat the king', 'You\'re the king now. The loser goes to the back of the line.'],
        [Crown, 'Win the title', `Win ${HILL_WINS} games while you're king. They don't have to be in a row.`],
      ];
    case 'bounty':
      return [
        [Swords, 'Play', started ? `Everyone plays everyone ${bountyRounds(n) === 2 ? 'twice' : `${bountyRounds(n)} times`}.` : 'Everyone plays everyone, 5 times with 3 players.'],
        [Coins, 'Collect', `Everyone starts with a bounty of ${BOUNTY} gold. Beat someone and you get theirs.`],
        [ArrowUp, 'Your bounty', `Every win in a row adds ${BOUNTY}. Lose and it drops back to ${BOUNTY}.`],
        [Crown, 'Win the title', 'Have the most gold. If the top two are level, they play one more game.'],
      ];
    case 'climb':
      return [
        [Swords, 'Play', 'Everyone starts on the ground. Each round, everyone plays everyone once.'],
        [ArrowUpDown, 'Up and down', 'Win a game and you go up a step. Lose and you go down one.'],
        [ChevronsUp, 'Jump', 'Beat someone 2 or more steps above you and you go up 2.'],
        [Ban, `Step ${LAST_STEP}`, 'You can\'t play power cards from here.'],
        [Crown, 'Win the title', `Win a game from step ${LAST_STEP}. If nobody has after ${started ? `round ${ladderRounds(n)}` : 'the last round'}, the highest player wins. If two are level, they play one more game.`],
      ];
    case 'double_elim':
      return [
        [Swords, 'First round', `${meet(1)}${top4} It decides where you start.`],
        [ArrowDown, 'Lose once', 'You drop to the lower bracket. You can still win it all.'],
        [HeartCrack, 'Lose twice', 'You\'re out. Bracket matches are first to win 2 games.'],
        [Crown, 'Win the title', 'The winners of both brackets meet in the grand final. First to win 3 games.'],
      ];
    case 'round_robin':
      // A round robin played before 2027-01-02 had no last round with Charges.
      if (t.championUserId != null && !t.series.some((s) => s.stage === 'joust')) return [[Swords, 'Play', 'Everyone plays everyone.'], [Crown, 'Win the title', 'Win the most games.']];
      return [
        [Swords, 'Play', !started ? 'Everyone plays everyone, over a few rounds.' : n > 4 ? 'Everyone plays everyone once, over two rounds.' : `${meet(n === 4 ? 2 : 3)} The ${n === 4 ? 'second' : 'third'} time is the last round.`],
        [ChessKnight, 'Charge', 'In the last round you have one Charge. Call it before you see your heroes. Whoever wins that game also takes a win from the loser.'],
        ...(started && (n > 4 || n === 2) ? [] : [[Flag, 'The last game', `${started ? 'The two in front play each other last.' : 'With 3 or 4 players, the two in front play each other last.'}`] as Rule]),
        [Crown, 'Win the title', 'Have the most wins. If the top two are level, they play one more game.'],
      ];
    case 'challenge':
      return [
        [Swords, 'One match', 'Best of 5: first to win 3 games. No power cards.'],
        [Crown, 'Win both titles', 'Each player puts up a title. The winner takes both, with their power-ups.'],
      ];
    default:
      return [];
  }
}

/** One rule: its icon, its name, and what it says in a sentence or two. The game's module adds its own the same way. */
export function HowRow({ icon: Icon, name, says, first, children }: { icon: LucideIcon; name: string; says: string; first?: boolean; children?: ReactNode }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <View style={styles.icon}><Icon size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} /></View>
      <View style={styles.flex}>
        <View accessible accessibilityLabel={`${name}. ${says}`}>
          <Text fixed style={styles.name}>{name}</Text>
          <Text muted>{says}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

/** How it works, always open (owner 2027-01-02: "it comes expanded and make it easier to understand for all"). */
export function HowItWorks({ tournament: t, children }: { tournament: Tournament; children?: ReactNode }) {
  const rules = rulesOf(t);
  if (rules.length === 0) return null;
  return (
    <View>
      <Text fixed accessibilityRole="header" style={styles.heading}>How it works</Text>
      <View style={styles.panel}>
        {rules.map(([icon, name, says], i) => <HowRow key={name} icon={icon} name={name} says={says} first={i === 0} />)}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { marginBottom: space.sm, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.5 },
  panel: { paddingHorizontal: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: { width: 24, height: 25, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25, letterSpacing: 0.4 },
});
