import type { NetWinsPoint } from '@arena/shared';
import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { colors, fonts, radius } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const HEIGHT = 150;
const PAD = { l: 26, r: 30, t: 18, b: 22 };

interface Props {
  points: NetWinsPoint[];
  nameOf: (id: number) => string;
  playerName: string;
}

const signed = (v: number) => (v > 0 ? `+${v}` : String(v));

/**
 * "Season so far": wins minus losses after each match, one line for one player (PLAN.md 8.4).
 * Above zero is tinted amber (it's made of wins), below zero grey. The peak and the latest value
 * are labelled; tap a point (or press and slide) to read that match; the readout stays until the next tap. Static, so Reduce Motion has nothing to stop.
 */
export function NetWinsChart({ points, nameOf, playerName }: Props) {
  const [width, setWidth] = useState<number>(0);
  const [active, setActive] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <Text variant="small" muted>
        The line starts after two matches.
      </Text>
    );
  }

  // A zero point at the start so the line begins on the baseline.
  const series = [0, ...points.map((p) => p.net)];
  const lo = Math.min(0, ...series);
  const hi = Math.max(0, ...series);
  const plotW = Math.max(1, width - PAD.l - PAD.r);
  const x = (i: number) => PAD.l + (i * plotW) / (series.length - 1);
  const y = (v: number) => PAD.t + ((hi - v) * (HEIGHT - PAD.t - PAD.b)) / (hi - lo || 1);
  const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(series.length - 1).toFixed(1)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const last = series.length - 1;
  let peak = 1;
  series.forEach((v, i) => {
    if (i > 0 && Math.abs(v) > Math.abs(series[peak]!)) peak = i;
  });
  const extreme = hi > 0 ? hi : lo;
  const end = points[points.length - 1]!;

  const pick = (e: GestureResponderEvent) => {
    const i = Math.round(((e.nativeEvent.locationX - PAD.l) / plotW) * (series.length - 1));
    setActive(Math.max(1, Math.min(last, i)));
  };

  const shown = active !== null ? points[active - 1] : null;

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${playerName}, wins minus losses: ${signed(end.net)} after ${points.length} matches. Best was ${signed(series[peak]!)} after match ${points[peak - 1]!.matchNo}.`}
      onStartShouldSetResponder={() => true}
      onResponderGrant={pick}
      onResponderMove={pick}
      style={styles.root}>
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <ClipPath id="above">
              <Rect x={0} y={0} width={width} height={y(0)} />
            </ClipPath>
            <ClipPath id="below">
              <Rect x={0} y={y(0)} width={width} height={HEIGHT} />
            </ClipPath>
          </Defs>
          <Path d={area} fill={colors.winner} fillOpacity={0.16} clipPath="url(#above)" />
          <Path d={area} fill={colors.track} fillOpacity={0.35} clipPath="url(#below)" />
          <Line x1={PAD.l} x2={width - PAD.r} y1={y(0)} y2={y(0)} stroke={colors.track} strokeDasharray="3 3" />
          <SvgText x={PAD.l - 6} y={y(0) + 4} fill={colors.textMuted} fontSize={11} fontFamily={fonts.regular} textAnchor="end">
            0
          </SvgText>
          {extreme !== 0 && (
            <SvgText x={PAD.l - 6} y={y(extreme) + 4} fill={colors.textMuted} fontSize={11} fontFamily={fonts.regular} textAnchor="end">
              {signed(extreme)}
            </SvgText>
          )}
          <Path d={line} fill="none" stroke={colors.text} strokeWidth={2} strokeLinejoin="round" />
          {peak !== last && (
            <>
              <Circle cx={x(peak)} cy={y(series[peak]!)} r={4} fill={colors.surface} stroke={colors.text} strokeWidth={2} />
              <SvgText
                x={Math.min(width - PAD.r - 40, Math.max(PAD.l + 40, x(peak)))}
                y={y(series[peak]!) + (series[peak]! >= 0 ? -9 : 17)}
                fill={colors.textMuted}
                fontSize={11}
                fontFamily={fonts.regular}
                textAnchor="middle">
                {`${signed(series[peak]!)} after match ${points[peak - 1]!.matchNo}`}
              </SvgText>
            </>
          )}
          <Circle cx={x(last)} cy={y(end.net)} r={5} fill={colors.text} stroke={colors.surface} strokeWidth={2} />
          <SvgText x={x(last) + 8} y={y(end.net) + 4} fill={colors.text} fontSize={12} fontFamily={fonts.bold}>
            {signed(end.net)}
          </SvgText>
          <SvgText x={PAD.l} y={HEIGHT - 4} fill={colors.textMuted} fontSize={11} fontFamily={fonts.regular}>
            Start
          </SvgText>
          <SvgText x={width - PAD.r} y={HEIGHT - 4} fill={colors.textMuted} fontSize={11} fontFamily={fonts.regular} textAnchor="end">
            Latest
          </SvgText>
          {active !== null && (
            <Line x1={x(active)} x2={x(active)} y1={PAD.t} y2={HEIGHT - PAD.b} stroke={colors.textMuted} strokeWidth={1} />
          )}
        </Svg>
      )}
      {shown && (
        <View
          pointerEvents="none"
          style={[styles.tip, { left: Math.min(Math.max(0, x(active!) - 64), Math.max(0, width - 140)) }]}>
          <Text variant="small" style={styles.bold}>
            Match {shown.matchNo} vs {nameOf(shown.opponentId)}
          </Text>
          <Text variant="small">
            <Text variant="small" color={shown.won ? colors.winner : colors.textMuted}>
              {shown.won ? 'Won' : 'Lost'}
            </Text>
            , now {signed(shown.net)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: HEIGHT },
  tip: {
    position: 'absolute',
    top: -6,
    width: 140,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  bold: { fontFamily: fonts.bold },
});
