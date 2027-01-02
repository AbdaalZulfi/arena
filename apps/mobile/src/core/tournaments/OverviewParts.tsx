import { Clapperboard, Crown } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { CARD_RATIO, KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { Worn } from '@/src/core/tags/Worn';
import { tookIt, useTitleHolds, wonBy, type Tournament } from '@/src/core/tournaments/api';
import { HillPips } from '@/src/core/tournaments/HillPips';
import type { FaceOf } from '@/src/core/tournaments/Step';
import { standing, story, totals } from '@/src/core/tournaments/story';
import { PHONE_RATIO, PowerUp, STAGE, TypePicture } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

/**
 * The tournament page's Overview, part by part (owner 2027-01-02): where it stands, what it's for, and the
 * champion. Every part is one panel under its heading, and nothing is said twice; the matches are on Rounds.
 */

interface Base {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  myId: number | null;
}

function Heading({ children }: { children: string }) {
  return <Text fixed accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

/** What's on in one line, then a line on each player, best placed first. Finished: how they finished. */
export function Where({ tournament: t, leagueId, nameOf, myId, face: Face }: Base & { face?: FaceOf }) {
  const done = t.championUserId != null;
  return (
    <View>
      <Heading>{done ? 'How they finished' : 'Where it stands'}</Heading>
      {!done && <Text muted style={styles.under}>{story(t, nameOf).now}</Text>}
      <View style={styles.panel}>
      {standing(t).map((r, i) => {
        const won = r.userId === t.championUserId;
        const tone = won ? colors.winner : undefined;
        const name = r.userId === myId ? 'You' : nameOf(r.userId);
        return (
          <View key={r.userId} accessible accessibilityLabel={`${name}. ${r.text}${r.figure ? `. ${r.figure}` : ''}${r.pips !== undefined ? `. ${r.pips} wins as king` : ''}`}
            style={[styles.row, i > 0 && styles.divider, r.out && !done && styles.out]}>
            {done && <Text fixed style={styles.place} color={tone ?? colors.textMuted}>{i + 1}</Text>}
            {Face && <View style={won && [styles.ring, styles.ringWon, styles.ringRow]}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={40} /></View>}
            <View style={styles.flex}>
              <Worn userId={r.userId} size={24}><Text fixed style={styles.name} color={tone} numberOfLines={1}>{name}</Text></Worn>
              <Text variant="small" muted>{r.text}</Text>
            </View>
            {r.pips !== undefined ? <HillPips wins={r.pips} won={won} /> : r.figure && !done ? <Text fixed style={[styles.figure, r.figure.length > 3 && styles.figureSmall]}>{r.figure}</Text> : null}
          </View>
        );
      })}
      </View>
    </View>
  );
}

const DAY = 86_400_000;
const days = (from: string, to: number) => {
  const n = Math.floor((to - Date.parse(from)) / DAY);
  return n < 1 ? 'less than a day' : `${n} ${n === 1 ? 'day' : 'days'}`;
};

/** What they play for: the type's picture with the real power card, and under it who holds the title and the pack. The title itself is the page's. */
export function Prize({ tournament: t, leagueId, nameOf, width, heading }: Omit<Base, 'myId'> & { width: number; heading?: boolean }) {
  const deck = useCards(leagueId);
  const holds = useTitleHolds(leagueId);
  const card = deck.data?.find((c) => c.titleId === t.titleId) ?? null;
  const hue = card ? KIND_COLOURS[card.kind]?.mid : undefined;
  const w = width - 2;
  const tall = Math.round(Math.min(w * PHONE_RATIO, 340));
  const cardW = Math.round(tall * 0.38);
  const at = { right: Math.round(w * 0.07), top: Math.round((tall - cardW * CARD_RATIO) * 0.35) };
  // A Challenge is for two titles: the challenger's power-up stands on the left.
  const stake = t.format === 'challenge' ? t.stake : null;
  const rival = (stake && deck.data?.find((c) => c.titleId === stake.titleId)) || null;
  const holdOf = (id: number | null | undefined) => holds.data?.find((h) => h.titleId === id && h.until == null);
  const hold = holdOf(t.titleId);
  const finished = t.status === 'finished';
  const held = !hold ? 'Nobody yet'
    : finished ? nameOf(hold.userId)
      : `${nameOf(hold.userId)}, ${days(hold.since, Date.now())}`;
  const facts: [string, string][] = stake ? [
    [stake.title ?? `${nameOf(stake.challengerId)}'s title`, stake.title ? nameOf(holdOf(stake.titleId)?.userId ?? stake.challengerId) : 'Not picked yet'],
    [t.title, nameOf(hold?.userId ?? t.defenderUserId)],
  ] : [
    ...(holds.data ? [['Title held by', held] as [string, string]] : []),
    ...(card && !finished && t.status !== 'cancelled' ? [['Winner scratches for', card.name] as [string, string]] : []),
  ];
  return (
    <View>
      {heading && <Heading>What they play for</Heading>}
      <View style={[styles.prize, { borderColor: colors.border }]}>
        <View style={{ height: tall }}>
          <TypePicture format={t.format} width={w} height={tall} hue={hue} glow={{ x: w - at.right - cardW / 2, y: at.top + (cardW * CARD_RATIO) / 2, r: cardW * 1.45 }} />
        </View>
        {card && <PowerUp card={card} width={cardW} at={at} />}
        {rival && <PowerUp card={rival} width={cardW} at={{ ...at, right: w - at.right - cardW }} left />}
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact} accessible accessibilityLabel={`${label} ${value}`}>
            <Text color={colors.textMuted}>{label}</Text>
            <Text color={colors.text} style={styles.value} numberOfLines={1}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Before it starts: everyone who's in, by face, the holder with their crown. */
export function WhosIn({ tournament: t, leagueId, nameOf, myId, face: Face }: Base & { face?: FaceOf }) {
  return (
    <View>
      <Heading>{t.entries.length === 0 ? 'Nobody is in yet' : t.entries.length === 1 ? '1 is in' : `${t.entries.length} are in`}</Heading>
      {t.entries.length > 0 && <View style={[styles.panel, styles.faces]}>
        {t.entries.map(({ userId: id }) => (
          <View key={id} style={styles.person} accessible accessibilityLabel={`${nameOf(id)}${id === t.defenderUserId ? ', defends the title' : ''}`}>
            {Face && <Face leagueId={leagueId} userId={id} name={nameOf(id)} size={56} />}
            <Worn userId={id} size={18} middle><Text variant="small" numberOfLines={1}>{id === myId ? 'You' : nameOf(id)}</Text></Worn>
            {id === t.defenderUserId && <Crown size={14} strokeWidth={iconStroke} color={colors.textMuted} />}
          </View>
        ))}
      </View>}
    </View>
  );
}

/** The champion at the top of a finished tournament's page, with how they won it. */
export function ChampionPoster({ tournament: t, leagueId, nameOf, face: Face }: Omit<Base, 'myId'> & { face?: FaceOf }) {
  const how = wonBy(t, nameOf);
  return (
    <View style={styles.champion} accessible accessibilityLabel={`${nameOf(t.championUserId)} is the champion. ${how}. ${tookIt(t, nameOf)}`}>
      <Text fixed style={styles.crown}>♛</Text>
      {Face && t.championUserId != null && <View style={[styles.ring, styles.ringWon]}><Face leagueId={leagueId} userId={t.championUserId} name={nameOf(t.championUserId)} size={92} /></View>}
      <Worn userId={t.championUserId} size={40} middle><Text fixed style={styles.championName} numberOfLines={1}>{nameOf(t.championUserId)}</Text></Worn>
      <Text>{how}</Text>
      <Text variant="small" muted>{tookIt(t, nameOf)}</Text>
    </View>
  );
}

/** The finished tournament in three numbers, and the way to your recap of it if you played. */
export function Numbers({ tournament: t, gameId, nameOf, myId, scoreLabel }: Omit<Base, 'leagueId'> & { gameId: string | undefined; scoreLabel: string }) {
  const router = useRouter();
  const n = totals(t);
  const recap = !!(gameId && gameModules[gameId]?.TournamentRecap) && t.entries.some((e) => e.userId === myId);
  if (n.games === 0) return null;
  return (
    <View style={[styles.panel, styles.numbers]}>
      <View style={styles.three}>
        {[[String(n.games), n.games === 1 ? 'game' : 'games'], [String(n.points), scoreLabel.toLowerCase()], [`${n.won}–${n.lost}`, nameOf(t.championUserId)]].map(([figure, label]) => (
          <View key={label} style={styles.number} accessible accessibilityLabel={`${figure} ${label}`}>
            <Text fixed style={styles.big}>{figure}</Text>
            <Text variant="small" muted numberOfLines={1}>{label}</Text>
          </View>
        ))}
        {recap && (
          <View style={styles.recap}>
            <IconButton icon={Clapperboard} label="Your recap" onPress={() => router.push({ pathname: '/recap/tournament/[tournamentId]', params: { tournamentId: String(t.id) } })} />
          </View>
        )}
      </View>
    </View>
  );
}


const styles = StyleSheet.create({
  heading: { marginBottom: space.sm, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.5 },
  flex: { flex: 1, minWidth: 0 },
  under: { marginTop: -space.xs, marginBottom: space.md },
  /** The one frame every part of Overview sits in. */
  panel: { paddingHorizontal: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  out: { opacity: 0.55 },
  place: { width: 14, fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  /** The champion's ring goes round the face without moving the name. */
  ringRow: { margin: -2 },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, letterSpacing: 0.4 },
  figure: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38 },
  figureSmall: { fontSize: 22, lineHeight: 26, letterSpacing: 0.4 },
  prize: { borderRadius: radius.surface, borderWidth: 1, backgroundColor: STAGE, overflow: 'hidden' },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, minHeight: 44, marginHorizontal: space.lg, borderTopWidth: 1, borderTopColor: colors.surfaceRaised },
  value: { flexShrink: 1, fontFamily: fonts.medium },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, paddingVertical: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  champion: { alignItems: 'center', gap: 2, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 32, lineHeight: 34 },
  championName: { marginTop: space.sm, fontFamily: fonts.display, fontSize: 54, lineHeight: 56, letterSpacing: 0.5, color: colors.winner },
  numbers: { paddingVertical: space.lg },
  three: { flexDirection: 'row', alignItems: 'center' },
  recap: { marginLeft: space.sm, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  number: { flex: 1, minWidth: 0, alignItems: 'center' },
  big: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44 },
});
