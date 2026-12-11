import { StyleSheet, View } from 'react-native';

import { colors, fonts, radius, roleLine } from '@/src/theme/tokens';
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
}

/**
 * A hero tile: initials on the role fill with the role icon in the corner. Official portraits
 * replace the initials once the connector syncs them (milestone 11).
 */
export function HeroTile({ name, fill, icon, size, selected }: Props) {
  const Icon = roleIcon(icon);
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, backgroundColor: fill },
        selected && styles.selected,
      ]}>
      <Text style={{ fontFamily: fonts.extraBold, fontSize: Math.round(size * 0.34), lineHeight: Math.round(size * 0.42) }} color="#FFFFFF">
        {initials(name)}
      </Text>
      <View style={styles.corner}>
        <Icon size={Math.max(12, Math.round(size * 0.2))} strokeWidth={2} color={roleLine(fill)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 2, borderColor: colors.winner },
  corner: { position: 'absolute', right: 4, bottom: 4, opacity: 0.9 },
});
