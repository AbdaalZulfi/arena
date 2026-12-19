import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { useLayout } from '@/src/theme/layout';
import { colors, fonts } from '@/src/theme/tokens';
import { ClashMark } from '@/src/ui/ClashMark';
import { Text } from '@/src/ui/Text';

/** The form's width on big screens. */
const FORM = 340;

/**
 * Sign in, welcome and change password on tablets and desktops (PLAN.md 8): the Arena logo, big, with its
 * name under it, on the left (on top on a tablet), and the form, 340 px wide, beside it (under it). Phones
 * get the page as it is, with the small logo over the form.
 *
 * The logo is the app's own mark (owner 2026-12-19: "you're not even using the proper logo"; until then
 * this side showed the word ARENA set huge over a field of ink dots, and the real logo only small).
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  const { wide, desktop } = useLayout();
  const [art, setArt] = useState<{ width: number; height: number } | null>(null);
  if (!wide) return <>{children}</>;
  const measure = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!art || art.width !== width || art.height !== height) setArt({ width, height });
  };
  // As big as its side allows, with room for the name under it.
  const logo = art ? Math.round(Math.max(96, Math.min(art.width * 0.46, art.height * 0.56, 320))) : 0;
  const name = Math.round(logo * 0.36);
  return (
    <View style={[styles.root, desktop && styles.row]}>
      <View style={[desktop ? styles.artSide : styles.artTop, styles.art]} onLayout={measure} accessible accessibilityLabel="Arena">
        {logo > 0 && (
          <>
            <ClashMark size={logo} glow />
            <Text fixed style={[styles.name, { fontSize: name, lineHeight: name, letterSpacing: Math.round(name * 0.12), marginLeft: Math.round(name * 0.12) }]}>
              ARENA
            </Text>
          </>
        )}
      </View>
      <View style={styles.formSide}>
        <View style={styles.form}>{children}</View>
      </View>
    </View>
  );
}

/**
 * Whether the page stands in the frame with the big logo, so it doesn't draw its own small one; and
 * whether the logo is over it (a tablet), so the form starts right under it instead of mid-page.
 */
export function useAuthLogo(): { framed: boolean; under: boolean } {
  const { wide, desktop } = useLayout();
  return { framed: wide, under: wide && !desktop };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row' },
  art: { alignItems: 'center', justifyContent: 'center' },
  artSide: { flex: 1.15, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.surface },
  artTop: { height: '40%', justifyContent: 'flex-end' },
  name: { fontFamily: fonts.display, color: colors.text },
  formSide: { flex: 1, alignItems: 'center' },
  form: { flex: 1, width: FORM + 40, maxWidth: '100%' },
});
