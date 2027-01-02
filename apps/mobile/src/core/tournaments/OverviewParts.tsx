import { Crown } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useCards } from '@/src/core/cards/api';
import { CARD_RATIO, KIND_COLOURS } from '@/src/core/cards/PowerCard';
import { nextSeries, playable, tookIt, useTitleHolds, wonBy, type Tournament } from '@/src/core/tournaments/api';
import { HillPips } from '@/src/core/tournaments/HillPips';
import { stakes } from '@/src/core/tournaments/knockout';
import { useSeriesOn } from '@/src/core/tournaments/live';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { Poster, type FaceOf } from '@/src/core/tournaments/Poster';
import { seriesAction, useReadiness } from '@/src/core/tournaments/readiness';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { standing, story, totals } from '@/src/core/tournaments/story';
import { PHONE_RATIO, PowerUp, STAGE, TypePicture } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconStroke, palettes, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Text } from '@/src/ui/Text';

/** The tournament page's Overview, part by part (owner 2027-01-02): what's on, where it stands, what it's for, and the champion. */

interface Base {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  myId: number | null;
}

const KNOCKOUT = ['climb', 'upper', 'lower', 'grand', 'decider'];

function Heading({ children }: { children: string }) {
  return <Text fixed accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

/**
 * The match to look at: yours first, then one being played, then the next one. With its one action, and
 * under it what the match is for.
 */
export function NowCard({ tournament: t, leagueId, gameId, nameOf, myId, isAdmin, scoreLabel, roles, width, onRounds }: Base & {
  gameId: string | undefined;
  isAdmin: boolean;
  scoreLabel: string;
  roles: RoleLook[];
  width: number;
  /** The admin's way to a match that isn't theirs: the Rounds tab. */
  onRounds: () => void;
}) {
  const module = gameId ? gameModules[gameId] : undefined;
  const on = useSeriesOn(leagueId, gameId);
  const { ready, step } = useReadiness(gameId, leagueId, t.id);
  const open = useOpenMatch(module?.MatchReveal);
  const all = t.series.filter((s) => playable(t, s));
  const mine = myId === null ? [] : all.filter((s) => s.player1Id === myId || s.player2Id === myId);
  // Of yours: one that is ready to play, then one waiting on your pick.
  const does = (s: (typeof all)[number]) => seriesAction(t, s, myId, isAdmin, !!step, ready);
  const s = mine.find((x) => does(x) === 'play') ?? mine.find((x) => does(x) === 'ready') ?? mine[0] ?? all.find((x) => on.includes(x.id)) ?? nextSeries(t);
  if (!s) return null;
  const yours = mine.includes(s);
  const live = on.includes(s.id);
  const act = does(s);
  const go = (reveal: boolean) => open({ leagueId, role: s.role ?? '', left: s.player1Id!, right: s.player2Id!, series: s.id }, reveal);
  const button =
    act === 'play' ? <Button title="Play" onPress={() => go(true)} />
      : act === 'ready' ? <Button title={step?.verb ?? 'Play'} onPress={() => go(false)} />
        : yours ? <Button title="Open" kind="quiet" onPress={() => go(false)} />
          : live ? <Button title="Watch" kind="quiet" onPress={() => go(false)} />
            : act === 'open' ? <Button title="Open" kind="quiet" onPress={onRounds} /> : null;
  const more = all.length - 1;
  return (
    <View style={styles.now}>
      <Poster t={t} series={s} width={width} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles} face={module?.ProfileAvatar}
        live={live} tag={yours ? 'Your match' : 'Up next'} foot={button} />
      <Text muted>{[KNOCKOUT.includes(s.stage) ? stakes(t, s, nameOf) : story(t, nameOf).then, more > 0 ? `${more} more to play now.` : ''].filter(Boolean).join(' ')}</Text>
    </View>
  );
}

/** One line on each player, best placed first: where they are and what they need. Finished: how they finished. */
export function Where({ tournament: t, leagueId, nameOf, myId, face: Face }: Base & { face?: FaceOf }) {
  const done = t.championUserId != null;
  return (
    <View>
      <Heading>{done ? 'How they finished' : 'Where it stands'}</Heading>
      {standing(t).map((r, i) => {
        const won = r.userId === t.championUserId;
        const tone = won ? colors.winner : undefined;
        const name = r.userId === myId ? 'You' : nameOf(r.userId);
        return (
          <View key={r.userId} accessible accessibilityLabel={`${name}. ${r.text}${r.figure ? `. ${r.figure}` : ''}${r.pips !== undefined ? `. ${r.pips} wins as king` : ''}`}
            style={[styles.row, i > 0 && styles.divider, r.out && !done && styles.out]}>
            {done && <Text fixed style={styles.place} color={tone ?? colors.textMuted}>{i + 1}</Text>}
            {Face && <View style={[styles.ring, won && styles.ringWon]}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={40} /></View>}
            <View style={styles.flex}>
              <Text fixed style={styles.name} color={tone} numberOfLines={1}>{name}</Text>
              <Text variant="small" muted>{r.text}</Text>
            </View>
            {r.pips !== undefined ? <HillPips wins={r.pips} won={won} /> : r.figure && !done ? <Text fixed style={[styles.figure, r.figure.length > 3 && styles.figureSmall]}>{r.figure}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const DAY = 86_400_000;
const days = (from: string, to: number) => {
  const n = Math.floor((to - Date.parse(from)) / DAY);
  return n < 1 ? 'less than a day' : `${n} ${n === 1 ? 'day' : 'days'}`;
};

/** What they play for: the type's picture with the real power card, the title, who holds it and for how long. */
export function Prize({ tournament: t, leagueId, nameOf, width, heading }: Omit<Base, 'myId'> & { width: number; heading?: boolean }) {
  const deck = useCards(leagueId);
  const holds = useTitleHolds(leagueId);
  const card = deck.data?.find((c) => c.titleId === t.titleId) ?? null;
  const hue = card ? KIND_COLOURS[card.kind]?.mid : undefined;
  const w = width - 2;
  const tall = Math.round(Math.min(w * PHONE_RATIO, 360));
  const cardW = Math.round(tall * 0.38);
  const at = { right: Math.round(w * 0.07), top: Math.round((tall - cardW * CARD_RATIO) * 0.35) };
  const hold = holds.data?.find((h) => h.titleId === t.titleId && h.until == null);
  const finished = t.status === 'finished';
  const held = !hold ? 'Nobody holds it yet.'
    : finished ? `${nameOf(hold.userId)} holds it now.`
      : `${nameOf(hold.userId)} has held it for ${days(hold.since, Date.now())}${hold.defences > 0 ? ` and defended it ${hold.defences === 1 ? 'once' : hold.defences === 2 ? 'twice' : `${hold.defences} times`}` : ''}.`;
  return (
    <View>
      {heading && <Heading>What they play for</Heading>}
      <View style={[styles.prize, { borderColor: hue ? `${hue}80` : dark.border }]}>
        <View style={{ height: tall }}>
          <TypePicture format={t.format} width={w} height={tall} hue={hue} glow={{ x: w - at.right - cardW / 2, y: at.top + (cardW * CARD_RATIO) / 2, r: cardW * 1.45 }} />
        </View>
        {card && <PowerUp card={card} width={cardW} at={at} />}
        <View style={styles.prizeWords}>
          <Text fixed style={styles.prizeTitle} color={dark.text} numberOfLines={1} adjustsFontSizeToFit>{t.title}</Text>
          {holds.data && <Text color={dark.text}>{held}</Text>}
          {card && !finished && t.status !== 'cancelled' && <Text color={dark.textMuted}>{`The champion also scratches a pack for the ${card.name} card.`}</Text>}
        </View>
      </View>
    </View>
  );
}

/** Before it starts: everyone who's in, by face, the holder with their crown. */
export function WhosIn({ tournament: t, leagueId, nameOf, myId, face: Face }: Base & { face?: FaceOf }) {
  return (
    <View>
      <Heading>{t.entries.length === 0 ? 'Nobody is in yet' : t.entries.length === 1 ? '1 is in' : `${t.entries.length} are in`}</Heading>
      <View style={styles.faces}>
        {t.entries.map(({ userId: id }) => (
          <View key={id} style={styles.person} accessible accessibilityLabel={`${nameOf(id)}${id === t.defenderUserId ? ', defends the title' : ''}`}>
            {Face && <View style={styles.ring}><Face leagueId={leagueId} userId={id} name={nameOf(id)} size={56} /></View>}
            <Text variant="small" numberOfLines={1}>{id === myId ? 'You' : nameOf(id)}</Text>
            {id === t.defenderUserId && <Crown size={14} strokeWidth={iconStroke} color={colors.textMuted} />}
          </View>
        ))}
      </View>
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
      <Text fixed style={styles.championName} numberOfLines={1}>{nameOf(t.championUserId)}</Text>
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
    <View style={styles.numbers}>
      <View style={styles.three}>
        {[[String(n.games), n.games === 1 ? 'game' : 'games'], [String(n.points), scoreLabel.toLowerCase()], [`${n.won}–${n.lost}`, nameOf(t.championUserId)]].map(([figure, label]) => (
          <View key={label} style={styles.number} accessible accessibilityLabel={`${figure} ${label}`}>
            <Text fixed style={styles.big}>{figure}</Text>
            <Text variant="small" muted numberOfLines={1}>{label}</Text>
          </View>
        ))}
      </View>
      {recap && <Button title="Recap" onPress={() => router.push({ pathname: '/recap/tournament/[tournamentId]', params: { tournamentId: String(t.id) } })} />}
    </View>
  );
}

const dark = palettes.dark;

const styles = StyleSheet.create({
  heading: { marginBottom: space.sm, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.5 },
  flex: { flex: 1, minWidth: 0 },
  now: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  out: { opacity: 0.55 },
  place: { width: 14, fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border },
  ringWon: { borderColor: colors.winner },
  name: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, letterSpacing: 0.4 },
  figure: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38 },
  figureSmall: { fontSize: 22, lineHeight: 26, letterSpacing: 0.4 },
  prize: { borderRadius: radius.control, borderWidth: 1, backgroundColor: STAGE, overflow: 'hidden' },
  prizeWords: { gap: space.xs, paddingHorizontal: space.lg, paddingBottom: space.lg },
  prizeTitle: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, letterSpacing: 0.5 },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  champion: { alignItems: 'center', gap: 2, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 32, lineHeight: 34 },
  championName: { marginTop: space.sm, fontFamily: fonts.display, fontSize: 54, lineHeight: 56, letterSpacing: 0.5, color: colors.winner },
  numbers: { gap: space.lg },
  three: { flexDirection: 'row' },
  number: { flex: 1, minWidth: 0, alignItems: 'center' },
  big: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44 },
});
