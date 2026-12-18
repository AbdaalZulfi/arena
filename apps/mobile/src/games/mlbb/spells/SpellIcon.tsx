import { Image } from 'expo-image';
import { Gem, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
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
export function SpellIcon({ name, size, banned }: { name: string; size: number; banned?: boolean }) {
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
}

/**
 * The spell card rule on one player this game (Spell Ban, Edict, Twin Spell), at the bottom of their half
 * of the match page, just above the heroes (owner 2026-12-18: the spell's icon with its name, down there
 * and easy to see). Both players see both; break it and you lose the game. Nothing without a rule.
 */
export function SpellRule({ leagueId, seriesId, userId, end }: { leagueId: number; seriesId: number; userId: number; end?: boolean }) {
  const live = useSeriesCards(leagueId, seriesId, true);
  const rules = (live.data?.rules ?? []).filter((r) => r.userId === userId);
  if (rules.length === 0) return null;
  return (
    <View style={[styles.rules, end && styles.end]}>
      {rules.map((r) => {
        const must = r.kind === 'must_take';
        // Dead Weight: an item, not a spell. No picture of it, so a gem.
        if (r.kind === 'must_buy') {
          return (
            <View key={r.kind + r.what} style={[styles.rule, end && styles.ruleEnd]} accessible accessibilityLabel={`First buy: ${r.what}, kept to the end`}>
              <View style={[styles.icon, styles.item]}>
                <Gem size={22} strokeWidth={2} color={colors.text} />
              </View>
              <View style={end && styles.end}>
                <Text variant="small" style={styles.what}>First buy, kept</Text>
                <Text fixed numberOfLines={1} style={[styles.name, r.what.length > 11 && styles.long]}>{r.what}</Text>
              </View>
            </View>
          );
        }
        return (
          <View key={r.kind + r.what} style={[styles.rule, end && styles.ruleEnd]} accessible
            accessibilityLabel={must ? `Must take ${r.what} this game` : `Can't take ${r.what} this game`}>
            <SpellIcon name={r.what} size={44} banned={!must} />
            <View style={end && styles.end}>
              <Text variant="small" style={styles.what}>{must ? 'Must take' : "Can't take"}</Text>
              <Text fixed numberOfLines={1} style={[styles.name, r.what.length > 11 && styles.long]}>{r.what}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  dim: { opacity: 0.7 },
  item: { width: 44, height: 44, borderRadius: 22 },
  rules: { gap: 6, marginTop: 6, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingLeft: 5, paddingRight: 12, borderRadius: 24, backgroundColor: 'rgba(17,24,39,0.78)' },
  ruleEnd: { flexDirection: 'row-reverse', paddingLeft: 12, paddingRight: 5 },
  what: { color: colors.text, lineHeight: 15 },
  // A long name (Power Crystal) would run out of its half at full size.
  long: { fontSize: 21, lineHeight: 23 },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 27, letterSpacing: 0.4, color: colors.text },
});
