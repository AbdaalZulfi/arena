import { Text as RNText, type TextProps } from 'react-native';

import { colors, type } from '@/src/theme/tokens';

type Variant = keyof typeof type;

interface Props extends TextProps {
  variant?: Variant;
  muted?: boolean;
  /** Scores, records, percentages: digits line up. */
  numeric?: boolean;
  color?: string;
}

/** The only text component: Schibsted Grotesk on the Scorecard scale. */
export function Text({ variant = 'body', muted, numeric, color, style, ...rest }: Props) {
  return (
    <RNText
      {...rest}
      style={[
        type[variant],
        { color: color ?? (muted ? colors.textMuted : colors.text) },
        numeric ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
