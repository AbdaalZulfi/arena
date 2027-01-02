import { Image } from 'expo-image';
import { EllipsisVertical } from 'lucide-react-native';
import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Worn } from '@/src/core/tags/Worn';
import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { HeroArt } from '@/src/games/mlbb/HeroArt';
import { initials } from '@/src/games/mlbb/heroes/HeroTile';
import { matchArtInk, type ArtInk } from '@/src/games/mlbb/heroes/useArt';
import { usePortrait } from '@/src/games/mlbb/heroes/usePortrait';
import { DIAGONAL, RoleSlice } from '@/src/games/mlbb/screens/MatchPoster';
import { colors, fonts, iconStroke, radius, roleLine, space, themeName } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

interface Props {
  boot: MlbbBootstrap;
  match: MlbbMatch;
  /** The season's matches, unfiltered: the two players' head-to-head. */
  season: MlbbMatch[];
  nameOf: (id: number) => string;
  /** The poster's height: 360 on a desktop, 320 on a tablet. */
  height: number;
  /** Admin: opens the match's sheet, where it's edited or deleted. */
  onOptions?: () => void;
}

/**
 * The selected match beside History's list on tablets and desktops (PLAN.md 8, "a list's detail opens
 * beside it"), drawn like the match page (owner 2026-12-19: "a proper diagonal cut"): the two heroes'
 * paintings either side of the round's diagonal, the left one over the round's colour, each player's
 * name, hero and kills under theirs (the winner's amber, the loser's painting greyed). One line under
 * it: the two players' head-to-head this season. An admin's edit and delete are behind one button in
 * the corner, which opens the match's sheet.
 */
export function MatchDetail({ boot, match: m, season, nameOf, height, onOptions }: Props) {
  const [w, setW] = useState<number>(0);
  const heroOf = (id: number | null | undefined) => boot.heroes.find((h) => h.id === id) ?? null;
  const h1 = heroOf(m.character1Id);
  const h2 = heroOf(m.character2Id);
  const role = boot.roles.find((r) => r.name === m.role);
  const RoleIcon = roleIcon(role?.icon);
  const fill = roleFill(m.role ?? '', role?.color);
  const p1Won = m.winnerId === m.player1Id;
  const ink = matchArtInk(boot.artStyle);
  const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // Their head-to-head this season, leader first: "13–3 to Rauf", or "4–4" when level.
  const between = season.filter(
    (x) => (x.player1Id === m.player1Id && x.player2Id === m.player2Id) || (x.player1Id === m.player2Id && x.player2Id === m.player1Id),
  );
  const wins1 = between.filter((x) => x.winnerId === m.player1Id).length;
  const wins2 = between.length - wins1;
  const headToHead =
    wins1 === wins2 ? `${wins1}–${wins2}` : `${Math.max(wins1, wins2)}–${Math.min(wins1, wins2)} to ${nameOf(wins1 > wins2 ? m.player1Id : m.player2Id)}`;

  // The round's diagonal, as on the match page: each painting is cut along it.
  const top = w * DIAGONAL.top;
  const bottom = w * DIAGONAL.bottom;
  const clip = { left: `0,0 ${top},0 ${bottom},${height} 0,${height}`, right: `${top},0 ${w},0 ${w},${height} ${bottom},${height}` };
  const big = height >= 340 ? 112 : 96;

  const who = (userId: number, hero: Hero | null, kills: number, won: boolean, right?: boolean) => (
    <View style={[styles.who, right ? styles.whoRight : styles.whoLeft]} accessible
      accessibilityLabel={`${nameOf(userId)}${hero ? ` as ${hero.name}` : ''}, ${kills} kills${won ? ', won' : ''}`}>
      <Worn userId={userId} size={24} before={right}>
        <Text fixed numberOfLines={1} style={styles.name} color={won ? colors.winner : colors.text}>
          {won && right ? '♛ ' : ''}
          {nameOf(userId)}
          {won && !right ? ' ♛' : ''}
        </Text>
      </Worn>
      <Text variant="small" muted numberOfLines={1}>
        {hero?.name ?? 'No hero'}
      </Text>
      <Text fixed numeric style={[styles.count, { fontSize: big, lineHeight: Math.round(big * 0.86) }]} color={won ? colors.winner : colors.textMuted}>
        {kills}
      </Text>
    </View>
  );

  return (
    <View style={styles.card} accessibilityLabel={`Match ${m.matchNo}`}>
      <View style={[styles.poster, { height }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <>
            <RoleSlice fill={fill} width={w} height={height} opacity={0.32} />
            <Side boot={boot} hero={h1} ink={ink} width={w} height={height} clip={clip.left} lost={!p1Won} />
            <Side boot={boot} hero={h2} ink={ink} width={w} height={height} clip={clip.right} lost={p1Won} right />
            <Svg style={StyleSheet.absoluteFill} width={w} height={height} pointerEvents="none">
              <Defs>
                <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0.35" stopColor={colors.bg} stopOpacity={0} />
                  <Stop offset="1" stopColor={colors.bg} stopOpacity={0.92} />
                </LinearGradient>
              </Defs>
              {/* The cut itself, as a hairline of the page between the two paintings. */}
              <Line x1={top} y1={0} x2={bottom} y2={height} stroke={colors.bg} strokeWidth={3} />
              <Rect x={0} y={0} width={w} height={height} fill={`url(#${id})`} />
            </Svg>
          </>
        )}
        {!!m.role && (
          <View style={styles.tag} accessible accessibilityLabel={`${m.role} round`}>
            <RoleIcon size={16} strokeWidth={iconStroke} color={roleLine(fill)} />
            <Text variant="small" style={styles.bold}>
              {m.role}
            </Text>
          </View>
        )}
        {onOptions && (
          <View style={styles.options}>
            <IconButton icon={EllipsisVertical} label={`Edit or delete match ${m.matchNo}`} onPress={onOptions} />
          </View>
        )}
        {who(m.player1Id, h1, m.score1, p1Won)}
        {who(m.player2Id, h2, m.score2, !p1Won, true)}
      </View>
      <View style={styles.foot} accessible accessibilityLabel={`This season: ${headToHead}`}>
        <Text muted style={styles.flex}>
          This season
        </Text>
        <Text numeric numberOfLines={1} style={styles.bold}>
          {headToHead}
        </Text>
      </View>
    </View>
  );
}

/**
 * One player's hero on their side of the cut: the 500 px painting, as big as the whole poster and centred
 * in their half, so it's at full strength at the cut and fades towards the poster's edges; greyed and
 * darkened for the loser. A hero without a painting, or a guest (who gets no paintings, PLAN.md 10), has
 * the portrait or the hero's initials in that half instead.
 */
function Side({ boot, hero, ink, width, height, clip, lost, right }: { boot: MlbbBootstrap; hero: Hero | null; ink: ArtInk; width: number; height: number; clip: string; lost: boolean; right?: boolean }) {
  const source = usePortrait(hero?.hasPortrait ? hero.id : null);
  const fill = hero ? roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color) : colors.surface;
  const plain = (
    <View style={[styles.plain, right ? styles.plainRight : styles.plainLeft, lost && styles.lost]}>
      {source ? (
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '22%', left: '50%' }} cachePolicy="disk" accessibilityIgnoresInvertColors />
      ) : (
        <Text fixed style={styles.initials} color={hero ? roleLine(fill) : colors.track}>
          {hero ? initials(hero.name) : ''}
        </Text>
      )}
    </View>
  );
  if (!hero?.hasArt) return plain;
  return (
    <HeroArt framed hero={hero} ink={ink} width={width} height={height} clip={clip} centerX={right ? 0.74 : 0.26} centerY={0.3} hold={0.6}
      opacity={ink ? 0.92 : 1} fallback={source ? null : plain} style={[StyleSheet.absoluteFill, lost && styles.lost]} />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, overflow: 'hidden', backgroundColor: colors.bg },
  poster: { overflow: 'hidden' },
  // The loser's hero in grey: a step darker on the dark page, paler on the light one (darkened there it
  // stood on the page as a dark blot).
  lost: (themeName === 'light' ? { filter: 'grayscale(1)', opacity: 0.45 } : { filter: 'grayscale(1) brightness(0.55)' }) as object,
  plain: { position: 'absolute', top: 0, bottom: 0, width: '50%', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, overflow: 'hidden' },
  plainLeft: { left: 0 },
  plainRight: { right: 0 },
  initials: { fontFamily: fonts.display, fontSize: 120, lineHeight: 124, textAlign: 'center', opacity: 0.35 },
  tag: { position: 'absolute', top: space.md, left: space.lg, flexDirection: 'row', alignItems: 'center', gap: 6 },
  options: { position: 'absolute', top: space.xs, right: space.xs },
  who: { position: 'absolute', bottom: 10, maxWidth: '46%' },
  whoLeft: { left: 24 },
  whoRight: { right: 24, alignItems: 'flex-end' },
  name: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 24 },
  count: { fontFamily: fonts.display, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: colors.border },
  bold: { fontFamily: fonts.bold },
  flex: { flex: 1 },
});
