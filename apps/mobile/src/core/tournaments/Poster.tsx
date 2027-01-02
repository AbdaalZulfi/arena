import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { bestOf, ladderPlaces, seriesLabel, type Place, type Series, type Tournament } from '@/src/core/tournaments/api';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { colors, fonts, radius, space, onFill } from '@/src/theme/tokens';
import { PulseDot } from '@/src/ui/PulseDot';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export type FaceOf = ComponentType<{ leagueId: number; userId: number; name: string; size: number }>;

const POSTER_H = 176;
/** Room under the fight for a button. */
const FOOT_H = 64;
/** Where the two faces stand, as a share of the width. */
const FACE_AT = { left: 0.21, right: 0.79 } as const;

/**
 * A match as a fight poster, in the Your turn cards' language: the role's colour cut across, both faces,
 * and VS, or the score once it's on. The winner is amber with ♛. A side that isn't settled is faint, with
 * both players who could still get there.
 */
export function Poster({ t, series: s, width: w, leagueId, nameOf, scoreLabel, roles, face: Face, live, tag, foot }: {
  t: Tournament;
  series: Series;
  width: number;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  scoreLabel: string;
  roles: RoleLook[];
  face?: FaceOf;
  /** It's being played right now. */
  live?: boolean;
  /** In the corner while it isn't being played: "Your match". */
  tag?: string;
  /** A button under the fight. */
  foot?: ReactNode;
}) {
  const tall = POSTER_H + (foot ? FOOT_H : 0);
  const known = (id: number | null | undefined): Place => ({ label: id != null ? nameOf(id) : 'To come', ids: id != null ? [id] : [], tag: null, firm: id != null });
  const [a, b] = s.stage === 'climb' ? ladderPlaces(t, s, nameOf) : [known(s.player1Id), known(s.player2Id)];
  const played = s.matchIds.length > 0;
  const decided = s.winnerId != null;
  const now = t.status === 'live' && !decided && a.firm && b.firm;
  const look = roles.find((r) => r.name.toLowerCase() === (s.role ?? '').toLowerCase());
  const fill = s.role ? roleFill(s.role, look?.color) : colors.track;
  const Icon = roleIcon(look?.icon);
  const single = s.winsNeeded === 1;
  const firstWon = s.winnerId === s.player1Id;

  const side = (p: Place, id: number | null | undefined, at: 'left' | 'right') => {
    const won = decided && s.winnerId === id;
    const pair = p.ids.length > 1;
    // Where they come in from, and the final's head start.
    const note = played ? null : [p.tag, at === 'right' && s.headStart2 > 0 ? '1–0 up' : null].filter(Boolean).join(' · ');
    return (
      <View style={[styles.side, { left: w * FACE_AT[at] - SIDE_W / 2 }, ((decided && !won) || !p.firm) && styles.faint]}>
        <Text fixed style={[styles.crown, !won && styles.hidden]}>♛</Text>
        <View style={styles.faces}>
          {Face && p.ids.length > 0
            ? p.ids.map((uid, i) => (
                <View key={uid} style={[styles.ring, won && styles.ringWon, i > 0 && styles.overlap]}>
                  <Face leagueId={leagueId} userId={uid} name={nameOf(uid)} size={pair ? 40 : 60} />
                </View>
              ))
            : <View style={[styles.ring, styles.empty]} />}
        </View>
        <Text fixed style={[styles.name, (pair || p.label.length > 10) && styles.nameSmall]} color={won ? colors.winner : colors.text} numberOfLines={1}>{p.label}</Text>
        {!!note && <Text variant="small" muted numberOfLines={1}>{note}</Text>}
      </View>
    );
  };

  return (
    <View style={[styles.box, { width: w, height: tall, borderColor: now ? colors.text : fill }]}>
    <View accessible
      accessibilityLabel={`${seriesLabel(t, s)}: ${a.label}${a.tag ? ` (${a.tag})` : ''}${played ? ` ${s.wins1} wins, ${s.score1} ${scoreLabel}` : ''} vs ${b.label}${b.tag ? ` (${b.tag})` : ''}${played ? ` ${s.wins2} wins, ${s.score2} ${scoreLabel}` : ''}${decided ? `. ${nameOf(s.winnerId)} won` : ''}`} style={styles.fight}>
      <Svg style={StyleSheet.absoluteFill} width={w} height={tall} pointerEvents="none">
        <Polygon points={`0,0 ${w * 0.62},0 ${w * 0.38},${tall} 0,${tall}`} fill={fill} fillOpacity={a.firm && b.firm ? 0.36 : 0.18} />
      </Svg>
      <View style={styles.head}>
        <View style={[styles.roleDot, { backgroundColor: fill }]}><Icon size={12} strokeWidth={2.5} color={onFill(fill)} /></View>
        <Text variant="small" numberOfLines={1} style={styles.flex}>{[seriesLabel(t, s), s.role, bestOf(s)].filter(Boolean).join(' · ')}</Text>
        {live && (
          <>
            <PulseDot />
            <Text variant="small">Playing now</Text>
          </>
        )}
        {!live && tag && <Text variant="small">{tag}</Text>}
      </View>
      {side(a, s.player1Id, 'left')}
      {side(b, s.player2Id, 'right')}
      <View style={styles.middle} pointerEvents="none">
        {played ? (
          <>
            <View style={styles.points}>
              <Text fixed style={styles.big} color={decided && firstWon ? colors.winner : colors.text}>{single ? s.score1 : s.wins1}</Text>
              <Text fixed style={styles.dash}>–</Text>
              <Text fixed style={styles.big} color={decided && !firstWon ? colors.winner : colors.text}>{single ? s.score2 : s.wins2}</Text>
            </View>
            <Text variant="small" muted numeric>{single ? scoreLabel : `${s.score1}–${s.score2} ${scoreLabel}`}</Text>
          </>
        ) : (
          <Text fixed style={styles.vs}>VS</Text>
        )}
      </View>
    </View>
    {foot && <View style={styles.foot}>{foot}</View>}
    </View>
  );
}

const SIDE_W = 124;

const styles = StyleSheet.create({
  fight: { height: POSTER_H },
  foot: { height: FOOT_H - 2, paddingHorizontal: space.md },
  box: { borderRadius: radius.card, borderWidth: 1, backgroundColor: colors.surface, overflow: 'hidden' },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingTop: 10 },
  roleDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  side: { position: 'absolute', top: 30, width: SIDE_W, alignItems: 'center' },
  faint: { opacity: 0.6 },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 18, lineHeight: 20 },
  hidden: { opacity: 0 },
  faces: { flexDirection: 'row', height: 66, alignItems: 'center' },
  ring: { borderRadius: 34, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  ringWon: { borderColor: colors.winner },
  overlap: { marginLeft: -14 },
  empty: { width: 64, height: 64, borderStyle: 'dashed' },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: 0.4, textAlign: 'center' },
  nameSmall: { fontSize: 16, lineHeight: 28, letterSpacing: 0 },
  middle: { position: 'absolute', left: 0, right: 0, top: 62, alignItems: 'center' },
  vs: { fontFamily: fonts.display, fontSize: 46, lineHeight: 48, color: colors.text, transform: [{ skewX: '-8deg' }] },
  points: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  big: { fontFamily: fonts.display, fontSize: 48, lineHeight: 50 },
  dash: { fontFamily: fonts.display, fontSize: 26, lineHeight: 50, color: colors.textMuted },
});
