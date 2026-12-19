import type { Rivalry } from '@arena/shared';
import { useState, useId } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroArt } from '@/src/games/mlbb/HeroArt';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, radius, roleLine, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/** How tall a rivalry's strip is, and how wide each hero's painting stands in it. */
const STRIP_H = 132;
const ART_W = 150;

/**
 * A rivalry in the list (PLAN.md 8.4; owner 2026-12-19, his pick of two looks: "go with the paintings"): a
 * small fight poster. The hero each has beaten the other with most, as its painting in full colour, the two
 * facing each other in the middle (the one behind dimmed); each name over their wins against the other at
 * the outer edges, the one ahead in amber. Wins only, in words. Tablets keep the card: both faces, the
 * score and one line.
 */
export function RivalryRow({ r, nameOf, faceOf, onPress, selected, card }: {
  r: Rivalry;
  nameOf: (id: number) => string;
  /** The hero that stands for a player in this rivalry. */
  faceOf: (id: number) => Hero | null;
  roles: MlbbBootstrap['roles'];
  onPress: () => void;
  selected?: boolean;
  /** Tablets: a bordered card in a row of three. */
  card?: boolean;
}) {
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  const lead = r.aWins > r.bWins;
  const [w, setW] = useState<number>(0);
  if (!card) {
    const tone = (wins: number, other: number) => (wins > other ? colors.winner : wins === other ? colors.text : colors.textMuted);
    const words = (id: number, wins: number, other: number, right: boolean) => (
      <View style={[styles.stripSide, right && styles.stripRight]}>
        <Text style={styles.stripName} numberOfLines={1}>{nameOf(id)}</Text>
        <Text fixed style={styles.stripNo} color={tone(wins, other)}>
          {wins}
          <Text fixed style={styles.stripUnit} color={tone(wins, other)}>{wins === 1 ? ' win' : ' wins'}</Text>
        </Text>
      </View>
    );
    const label = `${a} ${r.aWins} ${r.aWins === 1 ? 'win' : 'wins'}, ${b} ${r.bWins}. Open the rivalry`;
    const half = Math.round(w / 2);
    // Narrower in a narrow column (the list beside a rivalry on a desktop), so the words keep their room.
    const artW = Math.round(Math.min(ART_W, w * 0.4));
    const art = (id: number, wins: number, other: number, right: boolean) => {
      const hero = faceOf(id);
      if (!hero || half === 0) return null;
      return (
        // The two paintings stand in the middle, facing each other; the words keep the outer edges.
        <View pointerEvents="none" style={[styles.stripArt, { width: artW, left: right ? half - 6 : half - artW + 6 }, wins < other && styles.behind]}>
          <HeroArt hero={hero} width={artW} height={STRIP_H} centerY={0.28} hold={0.42} />
        </View>
      );
    };
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
        style={({ pressed }) => [styles.strip, (pressed || selected) && styles.on]}>
        {art(r.aId, r.aWins, r.bWins, false)}
        {art(r.bId, r.bWins, r.aWins, true)}
        {words(r.aId, r.aWins, r.bWins, false)}
        {words(r.bId, r.bWins, r.aWins, true)}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a} ${r.aWins}, ${b} ${r.bWins}. ${r.line}. Open the rivalry`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.card, (pressed || selected) && styles.on]}>
      <View style={styles.rowTop}>
        <PlayerFace userId={r.aId} name={a} size={46} />
        <View style={styles.flex}>
          <Text fixed style={[styles.score, styles.scoreCard]} color={colors.textMuted}>
            <Text fixed style={[styles.score, styles.scoreCard]} color={lead ? colors.winner : colors.textMuted}>{r.aWins}</Text>
            {' – '}
            {r.bWins}
          </Text>
        </View>
        <PlayerFace userId={r.bId} name={b} size={46} />
      </View>
      <Text variant="small" muted style={styles.center} numberOfLines={1}>
        {r.line}
      </Text>
    </Pressable>
  );
}

/**
 * One rivalry in depth (PLAN.md 8.4): both heroes big with the score, one line, who owns which round
 * as a leaning tower, the last six as hero pairs, and the record when one kill decides it.
 */
export function RivalryView({ r, boot, nameOf, faceOf, wide }: {
  r: Rivalry;
  boot: MlbbBootstrap;
  nameOf: (id: number) => string;
  faceOf: (id: number) => Hero | null;
  /** Big screens: the tower and the last six side by side. */
  wide?: boolean;
}) {
  const [w, setW] = useState<number>(0);
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  const heroOf = (id: number | null) => (id === null ? null : (boot.heroes.find((h) => h.id === id) ?? null));
  const half = Math.floor(w / 2);
  // The tower and the last six side by side only when the pane has room for both.
  const split = !!wide && w >= 620;
  const duelH = wide ? 290 : 230;
  // Who's ahead: amber for the leader only; level, neither is amber nor dimmed.
  const standing = (mine: number, theirs: number): 'ahead' | 'level' | 'behind' => (mine > theirs ? 'ahead' : mine === theirs ? 'level' : 'behind');
  const fadeId = `duel${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const side = (id: number, wins: number, place: 'ahead' | 'level' | 'behind', right: boolean) => {
    const hero = faceOf(id);
    const role = hero ? boot.roles.find((x) => x.name === hero.primaryRole) : undefined;
    return (
      <View style={[styles.half, { width: half, height: duelH }]}>
        {hero && half > 0 && (
          // The hero's 500 px painting, faded at its edges (user decision 2026-12-17); the portrait until it loads.
          <HeroArt
            hero={hero}
            width={half}
            height={duelH}
            centerY={0.3}
            hold={0.5}
            fallback={<HeroTile name={hero.name} fill={roleFill(hero.primaryRole, role?.color)} size={Math.max(half, duelH)} portraitId={hero.hasPortrait ? hero.id : null} bare />}
          />
        )}
        {place === 'behind' && <View style={styles.dim} />}
        <Svg style={styles.fade} width="100%" height="100%" pointerEvents="none">
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.3" stopColor={colors.bg} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${fadeId})`} />
        </Svg>
        <View style={[styles.duelText, right && styles.right]}>
          <Text style={styles.duelName}>{nameOf(id)}</Text>
          <Text fixed style={[styles.big, wide && styles.bigWide]} color={place === 'ahead' ? colors.winner : place === 'level' ? colors.text : colors.textMuted}>
            {wins}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View onLayout={onLayout} accessible={false}>
      <View style={[styles.duel, { height: duelH }]} accessible accessibilityLabel={`${a} ${r.aWins}, ${b} ${r.bWins}`}>
        {w > 0 && side(r.aId, r.aWins, standing(r.aWins, r.bWins), false)}
        {w > 0 && side(r.bId, r.bWins, standing(r.bWins, r.aWins), true)}
      </View>
      <View style={[styles.body, wide && styles.bodyWide]}>
        <Text style={styles.say}>{r.say}.</Text>
        <View style={[styles.cols, split && styles.colsWide]}>
          <View style={split ? styles.flex : undefined}>
            <Text variant="subheading" accessibilityRole="header" style={styles.h}>
              Who owns which round
            </Text>
            {r.roles.map((x) => {
              const role = boot.roles.find((y) => y.name === x.role);
              const Icon = roleIcon(role?.icon);
              const lean = -(x.aWins - x.bWins) / (x.aWins + x.bWins + 2);
              return (
                <View
                  key={x.role}
                  accessible
                  accessibilityLabel={`${x.role}: ${a} ${x.aWins}, ${b} ${x.bWins}`}
                  style={[styles.slab, x.aWins !== x.bWins && styles.slabLit, { transform: [{ translateX: lean * (w * (split ? 0.09 : 0.16)) }] }]}>
                  <Text fixed style={styles.slabNo} color={x.aWins > x.bWins ? colors.winner : colors.textMuted}>
                    {x.aWins}
                  </Text>
                  <View style={styles.slabRole}>
                    <Icon size={16} strokeWidth={2} color={roleLine(roleFill(x.role, role?.color))} />
                    <Text variant="label" numberOfLines={1}>
                      {x.role}
                    </Text>
                  </View>
                  <Text fixed style={[styles.slabNo, styles.right]} color={x.bWins > x.aWins ? colors.winner : colors.textMuted}>
                    {x.bWins}
                  </Text>
                </View>
              );
            })}
            {r.close.aWins + r.close.bWins > 0 && (
              <View style={styles.close} accessible accessibilityLabel={`Decided by one kill: ${a} ${r.close.aWins}, ${b} ${r.close.bWins}`}>
                <Text style={[styles.flex, styles.bold]}>Decided by one kill</Text>
                <Text fixed style={styles.closeNo} color={colors.textMuted}>
                  <Text fixed style={styles.closeNo} color={r.close.aWins > r.close.bWins ? colors.winner : colors.textMuted}>{r.close.aWins}</Text>
                  –
                  <Text fixed style={styles.closeNo} color={r.close.bWins > r.close.aWins ? colors.winner : colors.textMuted}>{r.close.bWins}</Text>
                </Text>
              </View>
            )}
          </View>
          <View style={split ? styles.last : undefined}>
            <Text variant="subheading" accessibilityRole="header" style={styles.h}>
              Last {Math.min(6, r.matches.length)}
            </Text>
            {r.matches.slice(-6).reverse().map((m) => {
              const ha = heroOf(m.aHero);
              const hb = heroOf(m.bHero);
              const tile = (h: Hero | null, won: boolean) => (
                <View style={[styles.tile, !won && styles.lost]}>
                  {h ? <HeroTile name={h.name} fill={roleFill(h.primaryRole, boot.roles.find((x) => x.name === h.primaryRole)?.color)} size={44} portraitId={h.hasPortrait ? h.id : null} bare /> : null}
                </View>
              );
              return (
                <View key={m.matchNo} style={styles.meet} accessible accessibilityLabel={`${ha?.name ?? '?'} ${m.aKills}, ${hb?.name ?? '?'} ${m.bKills}, ${m.aWon ? a : b} won`}>
                  {tile(ha, m.aWon)}
                  <Text fixed style={styles.meetNo} color={colors.textMuted}>
                    <Text fixed style={styles.meetNo} color={m.aWon ? colors.winner : colors.textMuted}>{m.aKills}</Text>–
                    <Text fixed style={styles.meetNo} color={m.aWon ? colors.textMuted : colors.winner}>{m.bKills}</Text>
                  </Text>
                  {tile(hb, !m.aWon)}
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 13, paddingHorizontal: 14, gap: space.sm },
  strip: { height: STRIP_H, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', overflow: 'hidden', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: space.edge, paddingBottom: 10 },
  stripArt: { position: 'absolute', top: 0, height: STRIP_H },
  behind: { opacity: 0.45 },
  stripSide: { maxWidth: '46%', zIndex: 1 },
  stripRight: { alignItems: 'flex-end' },
  stripName: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  stripNo: { fontFamily: fonts.display, fontSize: 60, lineHeight: 56, paddingTop: 6 },
  stripUnit: { fontFamily: fonts.display, fontSize: 20, lineHeight: 56, letterSpacing: 0.4 },
  card: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, paddingHorizontal: 12 },
  on: { backgroundColor: colors.surface },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  score: { fontFamily: fonts.display, fontSize: 42, lineHeight: 42, textAlign: 'center', paddingTop: 4 },
  scoreCard: { fontSize: 34, lineHeight: 36 },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  duel: { flexDirection: 'row', overflow: 'hidden' },
  half: { overflow: 'hidden', justifyContent: 'flex-end' },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, opacity: 0.6 },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  duelText: { position: 'absolute', left: 20, right: 20, bottom: 6 },
  right: { textAlign: 'right', alignItems: 'flex-end' },
  duelName: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 22 },
  big: { fontFamily: fonts.display, fontSize: 96, lineHeight: 92, paddingTop: 8 },
  bigWide: { fontSize: 112, lineHeight: 104 },
  body: { paddingTop: space.md, paddingBottom: space.section },
  bodyWide: { paddingHorizontal: 24 },
  say: { paddingBottom: space.md },
  cols: { gap: space.section },
  colsWide: { flexDirection: 'row', gap: 40 },
  h: { marginBottom: space.md, marginTop: space.sm },
  slab: { width: '76%', alignSelf: 'center', height: 46, marginBottom: 3, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceRaised, borderTopWidth: 3, borderTopColor: colors.track, paddingHorizontal: 12 },
  slabLit: { borderTopColor: colors.winnerEdge },
  slabNo: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, width: 26, paddingTop: 3 },
  slabRole: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  close: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg },
  closeNo: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, paddingTop: 3 },
  bold: { fontFamily: fonts.bold },
  last: { width: 220 },
  meet: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  meetNo: { flex: 1, fontFamily: fonts.display, fontSize: 27, lineHeight: 30, textAlign: 'center', paddingTop: 3 },
  tile: { width: 44, height: 44, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  lost: { opacity: 0.4 },
});
