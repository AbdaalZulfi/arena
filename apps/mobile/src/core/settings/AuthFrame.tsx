import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLayout } from '@/src/theme/layout';
import { colors, space } from '@/src/theme/tokens';
import { halftone, setLine, type InkGrid } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';

/** The form's width on big screens. */
const FORM = 340;

/**
 * Sign in, welcome and change password on tablets and desktops (PLAN.md 8, user decision
 * 2026-12-17): "ARENA" set huge in Bebas over a field of ink dots, on the left (on top on a tablet),
 * and the form, 340 px wide, beside it (under it). Phones get the page as it is.
 *
 * The approved design prints a hero there, but hero portraits are for signed-in users only (PLAN.md
 * 10) and nobody on these pages is signed in yet, so the dots are a plain spotlight instead. Core
 * code, so no game module.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  const { wide, desktop } = useLayout();
  const [art, setArt] = useState<{ width: number; height: number } | null>(null);
  if (!wide) return <>{children}</>;
  const measure = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!art || art.width !== width || art.height !== height) setArt({ width, height });
  };
  return (
    <View style={[styles.root, desktop && styles.row]}>
      <View style={desktop ? styles.artSide : styles.artTop} onLayout={measure} accessible accessibilityLabel="Arena">
        {art && <Wordmark width={art.width} height={art.height} desktop={desktop} />}
      </View>
      <View style={styles.formSide}>
        <View style={styles.form}>{children}</View>
      </View>
    </View>
  );
}

/** A soft round spot of ink around (cx, cy) with radius r (as parts of the size), for the dots behind the wordmark. */
function spotlight(size: number, cx: number, cy: number, r: number): InkGrid {
  const ink = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x / size - cx, y / size - cy) / r;
      ink[y * size + x] = Math.round(255 * Math.max(0, 1 - d) ** 1.6 * 0.85);
    }
  }
  return { size, ink };
}

/** Made once: the same grid object each time lets halftone() hand back the print it already drew. */
let desktopSpot: InkGrid | undefined;
let tabletSpot: InkGrid | undefined;

function Wordmark({ width, height, desktop }: { width: number; height: number; desktop: boolean }) {
  const edge = desktop ? 40 : 48;
  const shapes = useMemo(() => {
    // Desktop: brightest low on the left, running off the page; tablet: a round spot inside the art.
    const size = desktop ? Math.max(width, height) * 1.1 : height;
    const grid = desktop ? (desktopSpot ??= spotlight(64, 0.3, 0.62, 0.72)) : (tabletSpot ??= spotlight(64, 0.5, 0.5, 0.5));
    return halftone(grid, { x: (width - size) / 2, y: (height - size) / 2, size, ink: colors.track, fadeFrom: 0.8, fadeIn: 0.05, fadeSides: 0.05 }).still;
  }, [width, height, desktop]);
  // As wide as the art, unless that's taller than most of it.
  const type = setLine('ARENA', width - edge * 2, { maxHeight: height * 0.62 });
  const y = desktop ? height - type.height - 30 : (height - type.height) / 2 + space.lg;
  const word = setLine('ARENA', width - edge * 2, { x: edge, y, maxHeight: height * 0.62 });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Print box={{ width, height }} shapes={shapes} press />
      <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
        <Path d={word.d} fill={colors.text} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row' },
  artSide: { flex: 1.35, overflow: 'hidden' },
  artTop: { height: '56%', overflow: 'hidden' },
  formSide: { flex: 1, alignItems: 'center' },
  form: { flex: 1, width: FORM + space.edge * 2, maxWidth: '100%' },
});
