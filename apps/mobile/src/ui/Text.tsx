import { Text as RNText, StyleSheet, useWindowDimensions, type TextProps, type TextStyle } from 'react-native';

import { uiScale } from '@/src/theme/scale';
import { colors, type } from '@/src/theme/tokens';

type Variant = keyof typeof type;

interface Props extends TextProps {
  variant?: Variant;
  muted?: boolean;
  /** Scores, records, percentages: digits line up. */
  numeric?: boolean;
  color?: string;
  /** Keep the given font size as is (text already sized to its box, like hero initials). */
  fixed?: boolean;
}

/**
 * The only text component: Schibsted Grotesk on the Scorecard scale, sized to the window
 * (theme/scale.ts), so split screen and pop-up windows stay readable.
 */
export function Text({ variant = 'body', muted, numeric, color, fixed, style, ...rest }: Props) {
  const { width, height } = useWindowDimensions();
  const s = fixed ? 1 : uiScale(width, height);
  const base = type[variant];
  const own = StyleSheet.flatten(style) as TextStyle | undefined;
  const fontSize = (own?.fontSize ?? base.fontSize) * s;
  const lineHeight = own?.lineHeight ?? (own?.fontSize ? undefined : base.lineHeight);
  return (
    <RNText
      {...rest}
      style={[
        base,
        { color: color ?? (muted ? colors.textMuted : colors.text) },
        numeric ? { fontVariant: ['tabular-nums'] } : null,
        style,
        { fontSize: Math.round(fontSize), lineHeight: lineHeight === undefined ? undefined : Math.round(lineHeight * s) },
      ]}
    />
  );
}
