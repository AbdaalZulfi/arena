import type { Rivalry } from '@arena/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { colors, fonts, roleLine, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/**
 * Two players and the line between them (owner 2026-12-19: "having the profile over here would make much
 * more sense ... some kind of a diagonal cut ... tug of war"). Each player's own face at their end with
 * their name under it; their wins against the other stand on either side of a leaning line, and the line
 * stands where the wins put it: pushed towards whoever is behind, the ground won in amber. Level: the line
 * in the middle and no amber. No heroes here: a rivalry is between two people.
 */
function Tug({ r, nameOf, big }: { r: Rivalry; nameOf: (id: number) => string; big?: boolean }) {
  const [w, setW] = useState<number>(0);
  const h = big ? 176 : 112;
  const face = big ? 88 : 56;
  const total = r.aWins + r.bWins;
  // Where the line stands, as a share of the width: the middle when level, never into a face.
  const at = Math.min(0.64, Math.max(0.36, 0.5 + ((total === 0 ? 0.5 : r.aWins / total) - 0.5) * 0.6));
  const x = Math.round(w * at);
  const lean = Math.round(h * 0.14);
  const lead = r.aWins > r.bWins ? 'a' : r.bWins > r.aWins ? 'b' : null;
  const tone = (mine: number, theirs: number) => (mine > theirs ? colors.winner : mine === theirs ? colors.text : colors.textMuted);
  const who = (id: number, right: boolean) => (
    <View style={[styles.tugWho, right ? styles.tugWhoRight : styles.tugWhoLeft, { width: face + 28 }]}>
      <PlayerFace userId={id} name={nameOf(id)} size={face} />
      <Text style={[styles.tugName, big && styles.tugNameBig]} numberOfLines={1}>
        {nameOf(id)}
      </Text>
    </View>
  );
  return (
    <View style={{ height: h }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {w > 0 && (
        <>
          <Svg style={StyleSheet.absoluteFill} width={w} height={h} pointerEvents="none">
            {lead && (
              <Polygon
                points={lead === 'a' ? `0,0 ${x + lean},0 ${x - lean},${h} 0,${h}` : `${x + lean},0 ${w},0 ${w},${h} ${x - lean},${h}`}
                fill={colors.winner}
                fillOpacity={0.13}
              />
            )}
            <Line x1={x + lean} y1={0} x2={x - lean} y2={h} stroke={lead ? colors.winnerEdge : colors.border} strokeWidth={2} />
          </Svg>
          <View pointerEvents="none" style={[styles.tugNoBox, { right: w - x + 14 }]}>
            <Text fixed style={[styles.tugNo, big && styles.tugNoBig]} color={tone(r.aWins, r.bWins)}>{r.aWins}</Text>
          </View>
          <View pointerEvents="none" style={[styles.tugNoBox, { left: x + 14 }]}>
            <Text fixed style={[styles.tugNo, big && styles.tugNoBig]} color={tone(r.bWins, r.aWins)}>{r.bWins}</Text>
          </View>
        </>
      )}
      {who(r.aId, false)}
      {who(r.bId, true)}
    </View>
  );
}

/** A rivalry in the list (PLAN.md 8.4): the tug between its two players; a tap opens it. */
export function RivalryRow({ r, nameOf, onPress, selected }: {
  r: Rivalry;
  nameOf: (id: number) => string;
  onPress: () => void;
  selected?: boolean;
}) {
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a} ${r.aWins} ${r.aWins === 1 ? 'win' : 'wins'}, ${b} ${r.bWins}. Open the rivalry`}
      onPress={onPress}
      style={({ pressed }) => [styles.strip, (pressed || selected) && styles.on]}>
      <Tug r={r} nameOf={nameOf} />
    </Pressable>
  );
}

/**
 * One rivalry in depth (PLAN.md 8.4): the tug between the two, big, one line, who owns which round as a
 * leaning tower, the last six as the pairs of heroes they played, and the record when one kill decides it.
 */
export function RivalryView({ r, boot, nameOf, wide }: {
  r: Rivalry;
  boot: MlbbBootstrap;
  nameOf: (id: number) => string;
  /** Big screens: the tower and the last six side by side. */
  wide?: boolean;
}) {
  const [w, setW] = useState<number>(0);
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  const heroOf = (id: number | null) => (id === null ? null : (boot.heroes.find((h) => h.id === id) ?? null));
  // The tower and the last six side by side only when the pane has room for both.
  const split = !!wide && w >= 620;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  return (
    <View onLayout={onLayout} accessible={false}>
      <View style={styles.duel} accessible accessibilityLabel={`${a} ${r.aWins}, ${b} ${r.bWins}`}>
        <Tug r={r} nameOf={nameOf} big />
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
  strip: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, overflow: 'hidden' },
  on: { backgroundColor: colors.surfaceRaised },
  tugWho: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tugWhoLeft: { left: 10 },
  tugWhoRight: { right: 10 },
  tugName: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 18 },
  tugNameBig: { fontSize: 18, lineHeight: 22 },
  tugNoBox: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  tugNo: { fontFamily: fonts.display, fontSize: 60, lineHeight: 58, paddingTop: 6 },
  tugNoBig: { fontSize: 104, lineHeight: 98, paddingTop: 10 },
  flex: { flex: 1 },
  duel: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, overflow: 'hidden' },
  right: { textAlign: 'right', alignItems: 'flex-end' },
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
