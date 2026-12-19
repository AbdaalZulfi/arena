import { winRateByRole, type Rivalry, type StatsMatch } from '@arena/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { RoleRadar } from '@/src/games/mlbb/stats/RoleRadar';
import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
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
  const h = big ? 164 : 112;
  const face = big ? 68 : 56;
  const digit = big ? 88 : 60;
  const total = r.aWins + r.bWins;
  const lean = Math.round(h * 0.14);
  // Where the line stands: the middle when level, pushed towards whoever is behind, and never so far
  // that a number runs into a face (each number needs its own width beside the line).
  const room = (wins: number) => 10 + face + 28 + String(wins).length * digit * 0.44 + 14 + lean * 0.5;
  const wish = w * (0.5 + ((total === 0 ? 0.5 : r.aWins / total) - 0.5) * 0.6);
  const least = room(r.aWins);
  const most = w - room(r.bWins);
  const x = Math.round(least > most ? w / 2 : Math.min(most, Math.max(least, wish)));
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
export function RivalryView({ r, boot, matches, nameOf, wide }: {
  r: Rivalry;
  boot: MlbbBootstrap;
  /** The season's matches: each player's win rate by role comes from all of them, not only these two's. */
  matches: StatsMatch[];
  nameOf: (id: number) => string;
  /** Big screens: the tower and the last six side by side. */
  wide?: boolean;
}) {
  const [w, setW] = useState<number>(0);
  const a = nameOf(r.aId);
  const b = nameOf(r.bId);
  const heroOf = (id: number | null) => (id === null ? null : (boot.heroes.find((h) => h.id === id) ?? null));
  // Each player's roles, in the wheel's order; amber for whoever is ahead between them, none when level.
  const rolesOf = (id: number) => {
    const by = winRateByRole(matches, id);
    return boot.roles.filter((x) => x.active).map((x) => ({ name: x.name, icon: x.icon, color: x.color, played: by.get(x.name)?.played ?? 0, wins: by.get(x.name)?.wins ?? 0 }));
  };
  const inkA = r.aWins > r.bWins ? colors.winner : colors.text;
  const inkB = r.bWins > r.aWins ? colors.winner : colors.textMuted;
  // The tower and the last six side by side only when the pane has room for both.
  const split = !!wide && w >= 620;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  return (
    <View onLayout={onLayout} accessible={false}>
      <View style={styles.duel} accessible accessibilityLabel={`${a} ${r.aWins}, ${b} ${r.bWins}`}>
        <Tug r={r} nameOf={nameOf} big />
      </View>
      {/* Under the tug (owner 2026-12-19: "compare the radial for the two players"): the two players' radars
          over each other, each their season's win rate by role, whoever is ahead in amber; then their last
          meetings. The rows of wins by role and the leaning tower before them are gone. */}
      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={[styles.cols, split && styles.colsWide]}>
          <View style={split ? styles.flex : undefined}>
            <Text variant="subheading" accessibilityRole="header" style={styles.h}>
              Win rate by role
            </Text>
            <RoleRadar roles={rolesOf(r.aId)} versus={rolesOf(r.bId)} ink={inkA} versusInk={inkB} size={Math.round(Math.min(split ? w * 0.5 : w, 320))} />
            <View style={styles.legend}>
              {([[a, inkA], [b, inkB]] as const).map(([name, ink]) => (
                <View key={name} style={styles.legendItem}>
                  <View style={[styles.swatch, { backgroundColor: ink }]} />
                  <Text variant="label" numberOfLines={1}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <View style={split ? styles.last : undefined}>
            <Text variant="subheading" accessibilityRole="header" style={styles.h}>
              Last {Math.min(5, r.matches.length)}
            </Text>
            {r.matches.slice(-5).reverse().map((m) => {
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
  tugNameBig: { fontSize: 16, lineHeight: 20 },
  tugNoBox: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  tugNo: { fontFamily: fonts.display, fontSize: 60, lineHeight: 58, paddingTop: 6 },
  tugNoBig: { fontSize: 88, lineHeight: 84, paddingTop: 8 },
  flex: { flex: 1 },
  duel: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, overflow: 'hidden' },
  right: { textAlign: 'right', alignItems: 'flex-end' },
  body: { paddingTop: space.md, paddingBottom: space.section },
  bodyWide: { paddingHorizontal: 24 },
  cols: { gap: space.section },
  colsWide: { flexDirection: 'row', gap: 40 },
  h: { marginBottom: space.md, marginTop: space.sm },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, marginTop: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 2 },
  last: { width: 220 },
  meet: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  meetNo: { flex: 1, fontFamily: fonts.display, fontSize: 27, lineHeight: 30, textAlign: 'center', paddingTop: 3 },
  tile: { width: 44, height: 44, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  lost: { opacity: 0.4 },
});
