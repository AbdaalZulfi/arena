import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/src/theme/tokens';

/** The Arena mark: a split disc under an amber pointer (PLAN.md 9.1). */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Arena">
      <Path d="M12 6 A8 8 0 0 0 12 22 Z" fill={colors.text} />
      <Path d="M12 6 A8 8 0 0 1 12 22 Z" fill={colors.track} />
      <Circle cx="12" cy="14" r="2.2" fill={colors.bg} />
      <Path d="M9 1.5 H15 L12 5.5 Z" fill={colors.winner} />
    </Svg>
  );
}
