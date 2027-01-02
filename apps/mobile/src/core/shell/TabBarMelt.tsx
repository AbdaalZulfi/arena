import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/src/theme/tokens';

/** How far above the tabs the page starts to dissolve. */
const MELT = 44;

/**
 * What the phone's tabs stand on: the page's own colour, with no line and no shadow. The page dissolves into
 * it as it scrolls down to them (owner 2027-01-02: the tabs should merge "into the screen").
 */
export function TabBarMelt() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.melt}>
        <Svg width="100%" height={MELT}>
          <Defs>
            <LinearGradient id="tab-melt" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
              <Stop offset="0.35" stopColor={colors.bg} stopOpacity={0.28} />
              <Stop offset="0.7" stopColor={colors.bg} stopOpacity={0.78} />
              <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={MELT} fill="url(#tab-melt)" />
        </Svg>
      </View>
      <View style={styles.solid} />
    </View>
  );
}

const styles = StyleSheet.create({
  melt: { position: 'absolute', left: 0, right: 0, top: -MELT, height: MELT },
  solid: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg },
});
