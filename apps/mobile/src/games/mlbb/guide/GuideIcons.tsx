import type { GuideThing } from '@arena/shared';
import { Image } from 'expo-image';
import { CircleDot, Droplet, Flame, Megaphone, Sparkles, Target, Trees, Wind, type LucideIcon } from 'lucide-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSignedImage } from '@/src/core/session/useSignedImage';
import { useGuideData } from '@/src/games/mlbb/guide/useGuide';
import { colors, onFill } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';

/** Talents the game's data has no picture for: a plain icon that says roughly what they do. */
const PLAIN: Record<string, LucideIcon> = {
  thrill: Flame,
  swift: Wind,
  'seasoned-hunter': Target,
  'wilderness-blessing': Trees,
  'impure-rage': Droplet,
  'war-cry': Megaphone,
};

/**
 * An item's or talent's own picture from our API (signed-in users only, like a spell's), round as the game
 * draws it. An emblem has no picture we may use: it wears its role's colour and icon, the app's own.
 */
export const ThingIcon = memo(function ThingIcon({ thing, size }: { thing: GuideThing; size: number }) {
  const { roles } = useGuideData();
  const source = useSignedImage(thing.kind !== 'EMBLEM' && thing.iconAt ? `/v1/mlbb/guide/icons/${encodeURIComponent(thing.key)}` : null, `mlbb-guide-${thing.key}-${thing.iconAt ?? ''}`);
  const [failed, setFailed] = useState<boolean>(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (thing.kind === 'EMBLEM') {
    const role = roles.find((r) => r.name === thing.name);
    const Icon = role ? roleIcon(role.icon) : CircleDot;
    return (
      <View style={[styles.icon, round, { backgroundColor: role ? roleFill(role.name, role.color) : colors.textMuted }]} accessible={false}>
        <Icon size={Math.round(size * 0.5)} strokeWidth={2} color={role ? onFill(roleFill(role.name, role.color)) : colors.onColor} />
      </View>
    );
  }
  const Plain = PLAIN[thing.key] ?? Sparkles;
  return (
    <View style={[styles.icon, round]} accessible={false}>
      <Plain size={Math.round(size * 0.5)} strokeWidth={2} color={colors.textMuted} />
      {source && !failed && <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} />}
    </View>
  );
});

/** A skill's picture, round as the game draws it. */
export const SkillIcon = memo(function SkillIcon({ heroId, slot, iconAt, size }: { heroId: number; slot: number; iconAt: string | null; size: number }) {
  const source = useSignedImage(iconAt ? `/v1/mlbb/guide/skill-icons/${heroId}/${slot}` : null, `mlbb-skill-${heroId}-${slot}-${iconAt ?? ''}`);
  const [failed, setFailed] = useState<boolean>(false);
  return (
    <View style={[styles.icon, { width: size, height: size, borderRadius: size / 2 }]} accessible={false}>
      {source && !failed && <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} />}
    </View>
  );
});

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceRaised },
});
