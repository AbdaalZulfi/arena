import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { setLine } from '@/src/ui/press/press';

/** One line of wood type on the page, as wide as it's given (or as tall as `maxHeight`). */
export function WoodType({ text, width, ink, maxHeight }: { text: string; width: number; ink: string; maxHeight?: number }) {
  const { height } = setLine(text, width, { maxHeight });
  // Round letters reach a little over the line, and a comma hangs under it.
  const over = Math.ceil(height * 0.04);
  return (
    <View style={{ width, height }} accessible accessibilityLabel={text}>
      <Svg width={width} height={Math.ceil(height * 1.25) + over} style={{ position: 'absolute', top: -over }}>
        <Path d={setLine(text, width, { y: over, maxHeight }).d} fill={ink} />
      </Svg>
    </View>
  );
}
