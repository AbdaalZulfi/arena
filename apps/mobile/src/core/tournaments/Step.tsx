import { ChevronRight } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { bestOf, ladderPlaces, playable, seriesLabel, type Place, type Series, type TableRow, type Tournament } from '@/src/core/tournaments/api';
import { stakes } from '@/src/core/tournaments/knockout';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { Text } from '@/src/ui/Text';

/** A player's picture, from the game's module. */
export type FaceOf = ComponentType<{ leagueId: number; userId: number; name: string; size: number }>;

/** What every bracket picture is given. */
export interface PictureProps {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  face?: FaceOf;
  /** Series being played right now. */
  live: number[];
  /** How wide to draw it. */
  width: number;
  /** Whether a tap on this match leads anywhere. */
  canOpen: (s: Series) => boolean;
  /** Opens a match. */
  onMatch: (s: Series) => void;
  onTable: () => void;
}

/**
 * One match as a step of the bracket (owner 2027-01-02, after big "playing now" cards in the middle confused
 * him): its name, whether it's done, on or still to come, both sides with the score, and in words where its
 * winner and its loser go. No role colours; the winner is amber, and the match to play has the bright edge.
 */
export function StepCard({ tournament: t, series: s, leagueId, nameOf, face: Face, live, canOpen, onMatch }: Pick<PictureProps, 'tournament' | 'leagueId' | 'nameOf' | 'face' | 'live' | 'canOpen' | 'onMatch'> & { series: Series }) {
  const known = (id: number | null | undefined): Place => ({ label: id != null ? nameOf(id) : 'To come', ids: id != null ? [id] : [], tag: null, firm: id != null });
  const [a, b] = s.stage === 'climb' ? ladderPlaces(t, s, nameOf) : [known(s.player1Id), known(s.player2Id)];
  const decided = s.winnerId != null;
  const now = playable(t, s);
  const on = live.includes(s.id) && now;
  const scored = s.matchIds.length > 0;
  // A single game's score is its points; a best-of's is games won, the head start with them.
  const score = s.winsNeeded === 1 ? [s.score1, s.score2] : [s.wins1, s.wins2];
  const told = scored || (now && s.headStart2 > 0);
  const state = decided ? 'Done' : on ? 'Playing now' : now ? 'Up next' : 'Later';
  const words = stakes(t, s, nameOf);

  const side = (p: Place, id: number | null | undefined, right: boolean) => {
    const won = decided && s.winnerId === id;
    const note = scored ? null : [p.tag, right && !now && s.headStart2 > 0 ? '1–0 up' : null].filter(Boolean).join(', ');
    return (
      <View style={[styles.side, right && styles.sideRight, ((decided && !won) || !p.firm) && styles.faint]}>
        <View style={styles.faces}>
          {Face && p.ids.length > 0
            ? p.ids.slice(0, 2).map((uid, i) => (
                <View key={uid} style={[styles.ring, won && styles.ringWon, i > 0 && styles.overlap]}><Face leagueId={leagueId} userId={uid} name={nameOf(uid)} size={p.ids.length > 1 ? 30 : 40} /></View>
              ))
            : <View style={[styles.ring, styles.empty]} />}
        </View>
        <View style={styles.flex}>
          <Text fixed style={[styles.name, p.label.length > 9 && styles.nameSmall, right && styles.right]} color={won ? colors.winner : undefined} numberOfLines={p.firm ? 1 : 2}>{p.label}</Text>
          {!!note && <Text variant="small" muted numberOfLines={1} style={right && styles.right}>{note}</Text>}
        </View>
      </View>
    );
  };

  return (
    <Pressable disabled={!canOpen(s)} onPress={() => onMatch(s)} accessibilityRole={canOpen(s) ? 'button' : 'text'}
      accessibilityLabel={`${seriesLabel(t, s)}, ${state}. ${a.label} vs ${b.label}${told ? `, ${score[0]}–${score[1]}` : ''}. ${decided ? `${nameOf(s.winnerId)} won.` : words}`}
      style={({ pressed }) => [styles.card, now && styles.cardNow, pressed && styles.pressed]}>
      <View style={styles.head}>
        <Text fixed style={styles.title}>{seriesLabel(t, s)}</Text>
        <Text variant="small" muted numberOfLines={1} style={styles.flex}>{bestOf(s) ?? ''}</Text>
        {on && <PulseDot />}
        <Text variant="small" muted={!now}>{state}</Text>
      </View>
      <View style={styles.duel}>
        {side(a, s.player1Id, false)}
        {told
          ? <Text fixed style={styles.score}>{`${score[0]}–${score[1]}`}</Text>
          : <Text fixed style={styles.vs} color={colors.textMuted}>VS</Text>}
        {side(b, s.player2Id, true)}
      </View>
      {!decided && <Text variant="small" muted style={styles.words}>{words}</Text>}
    </Pressable>
  );
}

/** The games everyone plays first, as the bottom step: the places so far, and the way to the table. */
export function FirstRoundCard({ tournament: t, games, rows, title, words, leagueId, nameOf, face: Face, onTable }: Pick<PictureProps, 'tournament' | 'leagueId' | 'nameOf' | 'face' | 'onTable'> & {
  games: Series[];
  rows: TableRow[];
  title: string;
  /** What it's for. */
  words: string;
}) {
  const played = games.filter((s) => s.winnerId != null).length;
  const done = played === games.length;
  return (
    <Pressable accessibilityRole="button" onPress={onTable} accessibilityLabel={`${title}, ${played} of ${games.length} played. See the table`}
      style={({ pressed }) => [styles.card, !done && t.status === 'live' && styles.cardNow, pressed && styles.pressed]}>
      <View style={styles.head}>
        <Text fixed style={styles.title}>{title}</Text>
        <Text variant="small" muted style={styles.flex}>{done ? 'Done' : `${played} of ${games.length} played`}</Text>
        <Text variant="small" muted>Table</Text>
        <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
      </View>
      <View style={styles.places}>
        {rows.map((r, i) => (
          <View key={r.userId} style={styles.person}>
            {Face && <View style={styles.ring}><Face leagueId={leagueId} userId={r.userId} name={nameOf(r.userId)} size={32} /></View>}
            <Text variant="small" numberOfLines={1}>{nameOf(r.userId)}</Text>
            <Text variant="small" muted numeric>{played > 0 ? `${i + 1}. ${r.wins}–${r.losses}` : '–'}</Text>
          </View>
        ))}
      </View>
      {!done && <Text variant="small" muted style={styles.words}>{words}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, paddingHorizontal: space.md, paddingVertical: space.md, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardNow: { borderColor: colors.text },
  pressed: { backgroundColor: colors.surfaceRaised },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 25, letterSpacing: 0.4 },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  sideRight: { flexDirection: 'row-reverse' },
  right: { textAlign: 'right' },
  faint: { opacity: 0.55 },
  faces: { flexDirection: 'row' },
  ring: { borderRadius: radius.full, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  ringWon: { borderColor: colors.winner },
  overlap: { marginLeft: -14 },
  empty: { width: 44, height: 44, borderStyle: 'dashed' },
  name: { fontFamily: fonts.display, fontSize: 24, lineHeight: 27, letterSpacing: 0.4 },
  nameSmall: { fontSize: 17, lineHeight: 19, letterSpacing: 0.2 },
  score: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  vs: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  words: { paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  places: { flexDirection: 'row' },
  person: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1, paddingHorizontal: 2 },
});
