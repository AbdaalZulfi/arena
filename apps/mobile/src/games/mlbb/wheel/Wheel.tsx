import { targetAngle } from '@arena/shared';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, fonts, iconStroke, onFill } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';
import { roleIcon } from '@/src/ui/roleIcons';

export interface WheelRole {
  name: string;
  fill: string;
  /** The role's lucide icon name; a small wheel shows it in place of the name. */
  icon?: string | null;
}

export interface WheelHandle {
  /** Animates both rings so the given slices stop under the pointer, then calls onDone. */
  spinTo(roleIndex: number, pairIndex: number, onDone: () => void): void;
}

interface Props {
  size: number;
  roles: WheelRole[];
  /** Inner disc slices: [left name, right name]. */
  pairs: [string, string][];
  hubIcon: LucideIcon;
  hubIconColor: string;
  hubLabel: string;
  onHubPress: () => void;
  /** Long press: spin again (a fresh draw), whatever the wheel is showing. */
  onHubLongPress?: () => void;
  hubDisabled?: boolean;
  /**
   * Tablets and desktops (PLAN.md 8, "Tablets and desktops"): the wheel is far bigger than on a
   * phone, so each slice shows its role icon over the name and the type grows with the wheel.
   */
  roomy?: boolean;
  /**
   * A player's face for the disc, `side` 0 for the name on the left of the pair (the approved
   * tablet/desktop prototype). Only drawn when the faces and the one-line label fit every slice;
   * otherwise the disc keeps its two-line names.
   */
  renderFace?: (pair: number, side: 0 | 1, size: number) => ReactNode;
  ref?: Ref<WheelHandle>;
}

const SPIN_MS = 4000;
const OUTER_TURNS = 5;
const INNER_TURNS = 6;

/**
 * The draw wheel (PLAN.md 8.1): a flat role ring with gaps, a plain disc with the pairs, a small
 * amber pointer and a hub button. The result is picked first; the rings then animate to it. Rings
 * turn in opposite directions; a light haptic tick fires as each role slice passes the pointer.
 */
export function Wheel({ size, roles, pairs, hubIcon: HubIcon, hubIconColor, hubLabel, onHubPress, onHubLongPress, hubDisabled, roomy, renderFace, ref }: Props) {
  const reduceMotion = useReducedMotion();
  const outer = useSharedValue<number>(0);
  const inner = useSharedValue<number>(0);
  const roleCount = Math.max(roles.length, 1);

  useImperativeHandle(ref, () => ({
    spinTo(roleIndex, pairIndex, onDone) {
      const outerTo = targetAngle(roleIndex, roleCount, outer.value, OUTER_TURNS, 1, Math.random());
      const innerTo = targetAngle(pairIndex, Math.max(pairs.length, 1), inner.value, INNER_TURNS, -1, Math.random());
      if (reduceMotion) {
        outer.value = outerTo;
        inner.value = innerTo;
        onDone();
        return;
      }
      const easing = Easing.out(Easing.poly(4)); // ease-out quart
      inner.value = withTiming(innerTo, { duration: SPIN_MS, easing });
      outer.value = withTiming(outerTo, { duration: SPIN_MS, easing }, (finished) => {
        if (finished) scheduleOnRN(onDone);
      });
    },
  }));

  // Haptic tick each time a new role slice reaches the pointer; they slow down with the wheel.
  useAnimatedReaction(
    () => Math.floor((((-outer.value % 360) + 360) % 360) / (360 / roleCount)),
    (current, previous) => {
      if (previous !== null && current !== previous) scheduleOnRN(tick);
    },
  );

  const outerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${outer.value}deg` }] }));
  const innerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${inner.value}deg` }] }));

  const c = size / 2;
  const R = c - 2;
  const ringWidth = Math.max(34, size * 0.17);
  const r = R - ringWidth;
  const discR = r - 4;
  // A big wheel needs less of itself for the hub (the approved tablet/desktop prototype: a fifth).
  const hubSize = Math.round(size * (roomy ? 0.2 : 0.26));
  // Small wheels (split screen, pop-ups, small phones): role icons instead of names, which won't fit.
  const compact = size < 260;
  const iconPx = Math.round(Math.min(ringWidth * 0.55, 22));
  // Roomy: the name sits a little inside the ring's middle and the icon a little outside it.
  const roleFs = roomy ? clamp(size * 0.028, 14, 20) : Math.max(11, Math.min(14, size * 0.034));
  const roomyIcon = Math.round(clamp(size * 0.048, 18, 30));
  const nameShift = roomy && !compact ? size * 0.024 : 0;
  const faces = renderFace ? faceLayout(size, discR, hubSize / 2, pairs) : null;

  return (
    <View style={{ width: size, height: size + 10 }} accessible accessibilityLabel={`Wheel with ${roles.length} roles and ${pairs.length} pairs`}>
      <View style={{ width: size, height: size, marginTop: 10 }}>
        <Animated.View style={[StyleSheet.absoluteFill, outerStyle]}>
          <Svg width={size} height={size}>
            {roles.map((role, i) => {
              const a0 = (360 / roleCount) * i;
              const a1 = (360 / roleCount) * (i + 1);
              const mid = (a0 + a1) / 2;
              const [tx, ty] = point(c, (R + r) / 2 - nameShift, mid);
              // Reads upright when this slice stops under the pointer, which is the one that matters.
              const upright = mid;
              return (
                <G key={role.name}>
                  {roleCount === 1 ? (
                    <Circle cx={c} cy={c} r={(R + r) / 2} stroke={role.fill} strokeWidth={ringWidth} fill="none" />
                  ) : (
                    <Path d={sector(c, R, r, a0, a1)} fill={role.fill} stroke={colors.bg} strokeWidth={3} />
                  )}
                  {!compact && (
                  <SvgText
                    x={tx}
                    y={ty}
                    fill={onFill(role.fill)}
                    fontFamily={fonts.bold}
                    fontSize={roleFs}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    transform={`rotate(${upright} ${tx} ${ty})`}>
                    {role.name}
                  </SvgText>
                  )}
                </G>
              );
              })}
          </Svg>
          {/* Role icons as views over the ring, inside the rotating layer: an icon nested in the SVG
              ignores its position in the Android app and lands in the corner. */}
          {compact &&
            roles.map((role, i) => {
              const mid = (360 / roleCount) * (i + 0.5);
              const [tx, ty] = point(c, (R + r) / 2, mid);
              return <RoleGlyph key={role.name} icon={role.icon} x={tx} y={ty} size={iconPx} rotate={mid} ink={onFill(role.fill)} />;
            })}
          {roomy &&
            !compact &&
            roles.map((role, i) => {
              const mid = (360 / roleCount) * (i + 0.5);
              const [tx, ty] = point(c, (R + r) / 2 + size * 0.028, mid);
              return <RoleGlyph key={role.name} icon={role.icon} x={tx} y={ty} size={roomyIcon} rotate={mid} ink={onFill(role.fill)} />;
            })}
        </Animated.View>

        <Animated.View style={[StyleSheet.absoluteFill, innerStyle]}>
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={discR} fill={colors.surface} stroke={colors.border} strokeWidth={1} />
            {pairs.length > 1 &&
              pairs.map((_, i) => {
                const [x, y] = point(c, discR, (360 / pairs.length) * i);
                return <Line key={`l${i}`} x1={c} y1={c} x2={x} y2={y} stroke={colors.border} strokeWidth={1} />;
              })}
            {/* On a very small wheel (split screen, pop-up) the names would collide: show slices only. */}
            {!faces &&
              size >= 200 &&
              pairs.map(([a, b], i) => {
              // A single pair fills the disc: put its label at the top, under the pointer.
              const mid = pairs.length === 1 ? 0 : (360 / pairs.length) * (i + 0.5);
              const dist = hubSize / 2 + (discR - hubSize / 2) * 0.5;
              const [x, y] = point(c, dist, mid);
              const upright = mid; // upright under the pointer, like the role labels
              const fs = Math.max(11, Math.min(15, size * 0.036));
              return (
                <G key={`${a}-${b}`} transform={`rotate(${upright} ${x} ${y})`}>
                  <SvgText x={x} y={y - fs * 0.55} fill={colors.text} fontFamily={fonts.bold} fontSize={fs} textAnchor="middle" alignmentBaseline="central">
                    {a}
                  </SvgText>
                  <SvgText x={x} y={y + fs * 0.65} fill={colors.textMuted} fontFamily={fonts.regular} fontSize={fs * 0.86} textAnchor="middle" alignmentBaseline="central">
                    {`vs ${b}`}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
          {/* Faces as views in the turning disc, like the role icons (an image nested in the SVG
              doesn't follow its position on Android). Left face first, each upright under the pointer. */}
          {/* "Name vs Name" as the app's own text in the turning disc: a line of three runs in the drawing was
              laid out differently on Android, the names over the "vs" (owner report 2026-12-19). */}
          {faces &&
            pairs.map(([a, b], i) => {
              const mid = pairs.length === 1 ? 0 : (360 / pairs.length) * (i + 0.5);
              const [x, y] = point(c, faces.labelR, mid);
              const w = size * 0.5;
              const h = Math.round(faces.fs * 1.5);
              return (
                <View
                  key={`n${a}-${b}`}
                  pointerEvents="none"
                  style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${mid}deg` }] }}>
                  <Text fixed numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: faces.fs, lineHeight: h, color: colors.text }}>
                    {a}
                    <Text fixed style={{ fontFamily: fonts.regular, fontSize: faces.fs, color: colors.textMuted }}>{' vs '}</Text>
                    {b}
                  </Text>
                </View>
              );
            })}
          {faces &&
            renderFace &&
            pairs.map((_, i) => {
              const mid = pairs.length === 1 ? 0 : (360 / pairs.length) * (i + 0.5);
              const [x, y] = point(c, faces.faceR, mid);
              const rad = (mid * Math.PI) / 180;
              const off = faces.face / 2 + faces.gap / 2;
              return ([0, 1] as const).map((side) => {
                const sign = side === 0 ? -1 : 1;
                return (
                  <View
                    key={`f${i}-${side}`}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: x + sign * off * Math.cos(rad) - faces.face / 2,
                      top: y + sign * off * Math.sin(rad) - faces.face / 2,
                      width: faces.face,
                      height: faces.face,
                      transform: [{ rotate: `${mid}deg` }],
                    }}>
                    {renderFace(i, side, faces.face)}
                  </View>
                );
              });
            })}
        </Animated.View>

        {/* The whole wheel is the button (tap to spin, or to open Face-off after a spin); the hub shows it. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hubLabel}
          onPress={onHubPress}
          onLongPress={onHubLongPress}
          delayLongPress={450}
          accessibilityHint={onHubLongPress ? 'Hold to spin again' : undefined}
          disabled={hubDisabled}
          style={[StyleSheet.absoluteFill, styles.hubWrap, { borderRadius: size / 2 }]}>
          {({ pressed }) => (
            <View style={[styles.hub, { width: hubSize, height: hubSize, borderRadius: hubSize / 2 }, pressed && styles.hubPressed]}>
              <HubIcon size={Math.round(hubSize * 0.38)} strokeWidth={iconStroke} color={hubIconColor} />
            </View>
          )}
        </Pressable>
      </View>

      {/* Pointer: fixed at 12 o'clock, outside the rotating rings. */}
      <View style={[styles.pointer, { left: c - 8 }]} pointerEvents="none">
        <Svg width={16} height={14}>
          <Path d="M0 0 H16 L8 14 Z" fill={colors.winner} />
        </Svg>
      </View>
    </View>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Where the disc's faces go, or null when they don't fit: two faces side by side on each pair's
 * slice, with "Name vs Name" on one line between them and the hub. Five players (ten slices) is
 * already too tight even on a big wheel, so the faces only show when every slice has the room.
 */
function faceLayout(size: number, discR: number, hubR: number, pairs: [string, string][]) {
  if (pairs.length === 0) return null;
  const face = Math.round(clamp(size * 0.09, 32, 64));
  const gap = Math.round(face * 0.16);
  const fs = clamp(size * 0.025, 12, 16);
  const faceR = hubR + (discR - hubR) * 0.64;
  const labelR = faceR - face / 2 - gap - fs * 0.6;
  if (labelR - fs * 0.6 < hubR + 4 || faceR + face / 2 > discR - 4) return null;
  // The chord a slice has at a radius (a single pair has the whole disc).
  const room = (radius: number) => (pairs.length === 1 ? radius * 1.6 : 2 * radius * Math.sin(Math.PI / pairs.length) * 0.9);
  const longest = Math.max(...pairs.map(([a, b]) => `${a} vs ${b}`.length));
  // Pulp Display averages under half an em per character (measured: "Arsalan vs Abdaal" is 0.48).
  if (room(faceR - face / 2) < face * 2 + gap || room(labelR) < longest * fs * 0.5) return null;
  return { face, gap, fs, faceR, labelR };
}

function tick() {
  Haptics.selectionAsync().catch(() => undefined);
}

/** A point at `radius` from the centre, `deg` degrees clockwise from 12 o'clock. */
function point(c: number, radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [c + radius * Math.sin(rad), c - radius * Math.cos(rad)];
}

/** An annular sector from a0 to a1 (degrees clockwise from 12 o'clock) between radii r and R. */
function sector(c: number, R: number, r: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0;
  const [x0, y0] = point(c, R, a0);
  const [x1, y1] = point(c, R, a1);
  const [x2, y2] = point(c, r, a1);
  const [x3, y3] = point(c, r, a0);
  return `M${x0} ${y0} A${R} ${R} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 ${large} 0 ${x3} ${y3} Z`;
}

const styles = StyleSheet.create({
  hubWrap: { alignItems: 'center', justifyContent: 'center' },
  hub: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hubPressed: { backgroundColor: colors.border },
  pointer: { position: 'absolute', top: 0 },
});

/** A role's icon at a point on the ring, turned with its slice, in the ink that reads on the role colour. */
function RoleGlyph({ icon, x, y, size, rotate, ink }: { icon?: string | null; x: number; y: number; size: number; rotate: number; ink: string }) {
  const Icon = roleIcon(icon);
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, transform: [{ rotate: `${rotate}deg` }] }}>
      <Icon size={size} strokeWidth={2} color={ink} />
    </View>
  );
}
