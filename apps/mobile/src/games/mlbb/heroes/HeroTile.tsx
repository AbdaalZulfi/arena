import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePortrait } from '@/src/games/mlbb/heroes/usePortrait';
import { colors, fonts, radius, roleLine, onFill } from '@/src/theme/tokens';
import { roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

/** "Brody" → "BR"; "Yi Sun-shin" → "YS"; "Popol and Kupa" → "PK"; "X.Borg" → "XB" (PLAN.md 8.3). */
export function initials(name: string): string {
  const words = name.split(/[\s.\-']+/).filter((w) => w && w.toLowerCase() !== 'and');
  if (words.length >= 2) return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
  return name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase();
}

interface Props {
  name: string;
  fill: string;
  icon?: string | null;
  size: number;
  selected?: boolean;
  /** The hero's id when it has a stored portrait (HeroDto.hasPortrait); otherwise initials only. */
  portraitId?: number | null;
  /** A round avatar (History rows): no corner role icon, which a circle would clip. */
  round?: boolean;
  /** No corner role icon: the colour behind already says the role (tournament cards). */
  bare?: boolean;
}

/**
 * A hero tile (PLAN.md 10): the official portrait from our API for signed-in users, over initials
 * on the role fill. The initials are always drawn first, so a slow or failed portrait still leaves
 * a complete tile. The role icon sits in the corner either way.
 */
export function HeroTile({ name, fill, icon, size, selected, portraitId, round, bare }: Props) {
  const Icon = roleIcon(icon);
  const source = usePortrait(portraitId);
  const [failed, setFailed] = useState<boolean>(false);
  const reduceMotion = useReducedMotion();
  const showPortrait = source !== null && !failed;
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: fill }, round && { borderRadius: size / 2 }, selected && styles.selected]}>
      <Text fixed style={{ fontFamily: fonts.extraBold, fontSize: Math.round(size * 0.34), lineHeight: Math.round(size * 0.42) }} color={onFill(fill)}>
        {initials(name)}
      </Text>
      {showPortrait && (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          transition={reduceMotion ? 0 : 120}
          accessibilityIgnoresInvertColors
          onError={() => setFailed(true)}
        />
      )}
      {!round && !bare && (
      <View style={[styles.corner, showPortrait && { backgroundColor: fill }]}>
        <Icon size={Math.max(12, Math.round(size * 0.2))} strokeWidth={2} color={showPortrait ? onFill(fill) : roleLine(fill)} />
      </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  selected: { borderWidth: 2, borderColor: colors.winner },
  corner: { position: 'absolute', right: 3, bottom: 3, padding: 2, borderRadius: radius.control, opacity: 0.95 },
});
