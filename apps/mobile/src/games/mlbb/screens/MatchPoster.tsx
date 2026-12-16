import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** The round's role colour on one half, cut on the diagonal (as on the Rounds cards). */
export function RoleSlice({ fill, width, height, opacity = 0.16 }: { fill: string; width: number; height: number; opacity?: number }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Polygon points={`0,0 ${width * 0.64},0 ${width * 0.22},${height} 0,${height}`} fill={fill} fillOpacity={opacity} />
    </Svg>
  );
}

/**
 * The match as a poster (user decisions 2026-12-14/16): the role badge, "Match 47" in Bebas, and for
 * a tournament match its stage and role. The tournament's title is in the top bar.
 */
export function MatchPoster({ role, look, matchNo, stage }: {
  role: string;
  look?: { color?: string | null; icon?: string | null } | null;
  matchNo: number;
  /** "Qualifier round 1 · Mage"; none for a match off the wheel (its role is in the top bar). */
  stage?: string | null;
}) {
  const fill = roleFill(role, look?.color);
  const Icon = roleIcon(look?.icon);
  return (
    <View style={styles.poster} accessible accessibilityLabel={`Match ${matchNo}${stage ? `, ${stage}` : `, ${role} round`}`}>
      <View style={[styles.ring, { backgroundColor: `${fill}40` }]}>
        <View style={[styles.badge, { backgroundColor: fill }]}>
          <Icon size={26} strokeWidth={2.25} color="#FFFFFF" />
        </View>
      </View>
      <Text fixed style={styles.title} numberOfLines={1}>{`Match ${matchNo}`}</Text>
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
