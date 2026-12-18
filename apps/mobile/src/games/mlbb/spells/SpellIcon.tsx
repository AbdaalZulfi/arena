import { Image } from 'expo-image';
import { Gem, Sparkles } from 'lucide-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { useSeriesCards } from '@/src/core/cards/api';
import { useSpellIcon } from '@/src/games/mlbb/spells/useSpellIcon';
import { colors, fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A battle spell's own icon from the game (owner 2026-12-18), round as the game draws it. A plain spark
 * until it loads, and when the server has none. `banned`: struck through and dimmed.
 */
export const SpellIcon = memo(function SpellIcon({ name, size, banned }: { name: string; size: number; banned?: boolean }) {
  const source = useSpellIcon(name);
  const [failed, setFailed] = useState<boolean>(false);
  return (
    <View style={[styles.icon, { width: size, height: size, borderRadius: size / 2 }]} accessible={false}>
      <Sparkles size={Math.round(size * 0.5)} strokeWidth={2} color={colors.textMuted} />
      {source && !failed && (
        <Image source={source} style={[StyleSheet.absoluteFill, banned && styles.dim]} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} />
      )}
      {banned && (
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Line x1={size * 0.18} y1={size * 0.82} x2={size * 0.82} y2={size * 0.18} stroke={colors.danger} strokeWidth={Math.max(2.5, size * 0.1)} strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
});

const ICON = 44;

/** How each kind of rule reads: the line over the name, and what a screen reader says. */
const WORDS: Record<string, { over: string; said: (what: string) => string }> = {
  must_take: { over: 'Must take', said: (what) => `Must take ${what} this game` },
  cant_take: { over: "Can't take", said: (what) => `Can't take ${what} this game` },
  must_buy: { over: 'First buy, kept', said: (what) => `First buy: ${what}, kept to the end` },
};

/**
 * The rules cards put on one player inside the game itself this game, at the bottom of their half of the
 * match page, just above the heroes (owner 2026-12-18: the icon with the name, down there and easy to see):
 * a battle spell they must or can't take (Spell Ban, Edict, Twin Spell), an item they must buy first and
 * keep (Dead Weight; no picture of it, so a gem). Both players see both; break one and you lose the game.
 * Nothing without a rule.
 */
export function SpellRule({ leagueId, seriesId, userId, end }: { leagueId: number; seriesId: number; userId: number; end?: boolean }) {
  const live = useSeriesCards(leagueId, seriesId, true);
  const rules = (live.data?.rules ?? []).filter((r) => r.userId === userId && WORDS[r.kind]);
  if (rules.length === 0) return null;
  return (
    <View style={[styles.rules, end && styles.end]}>
      {rules.map((r) => (
        <View key={r.kind + r.what} style={[styles.rule, end && styles.ruleEnd]} accessible accessibilityLabel={WORDS[r.kind]!.said(r.what)}>
          {r.kind === 'must_buy' ? (
            <View style={[styles.icon, styles.item]}>
              <Gem size={22} strokeWidth={2} color={colors.text} />
            </View>
          ) : (
            <SpellIcon name={r.what} size={ICON} banned={r.kind === 'cant_take'} />
          )}
          <View style={end && styles.end}>
            <Text variant="small" style={styles.over}>{WORDS[r.kind]!.over}</Text>
            {/* A long name (Power Crystal) would run out of its half at full size. */}
            <Text fixed numberOfLines={1} style={[styles.name, r.what.length > 11 && styles.long]}>{r.what}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  dim: { opacity: 0.7 },
  item: { width: ICON, height: ICON, borderRadius: ICON / 2 },
  rules: { gap: 6, marginTop: 6, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleEnd: { flexDirection: 'row-reverse' },
  over: { color: colors.text, lineHeight: 15 },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 27, letterSpacing: 0.4, color: colors.text },
  long: { fontSize: 21, lineHeight: 23 },
});
