import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** Where things sit on the match screen, shared with the reveal so the poster doesn't move between them. */
export function useMatchLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const uiScale = useUiScale();
  // Plates share the width with the "vs" column.
  const plateWidth = Math.floor((width - space.edge * 2 - 44 - space.sm * 2) / 2);
  const compact = plateWidth < 130 || uiScale < 0.9;
  return { plateWidth, compact, barHeight: insets.top + space.xs + 44, bottomHeight: insets.bottom + space.lg + (compact ? 0 : 48) };
}

/** The round's role colour on one half, cut on the diagonal (as on the Rounds cards). */
export function RoleSlice({ fill, width, height, opacity = 0.16 }: { fill: string; width: number; height: number; opacity?: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Polygon points={`0,0 ${width * 0.64},0 ${width * 0.22},${height} 0,${height}`} fill={fill} fillOpacity={opacity} />
    </Svg>
  );
}

/**
 * The match as a poster (user decisions 2026-12-14/16): the role badge and, in Bebas, what's being
 * played for: a tournament's title with its stage and role under it ("Match 47" is in the top bar), or
 * "Match 47" for a match off the wheel.
 */
export function MatchPoster({ role, look, matchNo, title, stage }: {
  role: string;
  look?: { color?: string | null; icon?: string | null } | null;
  matchNo: number;
  /** The tournament's title; none for a match off the wheel. */
  title?: string | null;
  /** "Qualifier round 1 · Mage"; none for a match off the wheel (its role is in the top bar). */
  stage?: string | null;
}) {
  const { width } = useWindowDimensions();
  const words = title ?? `Match ${matchNo}`;
  // A long title shrinks to fit the width (Bebas is about 0.37 of its size per letter); past that it
  // takes two lines.
  const room = width - space.edge * 2;
  const size = Math.max(32, Math.min(44, Math.floor(room / (words.length * 0.37))));
  const fill = roleFill(role, look?.color);
  const Icon = roleIcon(look?.icon);
  return (
    <View style={styles.poster} accessible accessibilityLabel={`${title ? `${title}, ` : ''}Match ${matchNo}${stage ? `, ${stage}` : `, ${role} round`}`}>
      <View style={[styles.ring, { backgroundColor: `${fill}40` }]}>
        <View style={[styles.badge, { backgroundColor: fill }]}>
          <Icon size={26} strokeWidth={2.25} color="#FFFFFF" />
        </View>
      </View>
      <Text fixed style={[styles.title, { maxWidth: room, fontSize: size, lineHeight: size + 2 }]} numberOfLines={2}>{words}</Text>
      {stage && (
        <Text variant="small" muted numberOfLines={1}>
          {stage}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: { alignItems: 'center', gap: space.xs },
  ring: { padding: 6, borderRadius: 40, marginBottom: space.sm },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 44, color: colors.text, letterSpacing: 0.5, textAlign: 'center' },
});
