import { match, reasons, rowName, statLine, verdict, type GuideHero, type GuideThing } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ChevronRight } from 'lucide-react-native';
import type { RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { GuideProvider, useGuideData } from '@/src/games/mlbb/guide/useGuide';
import { colors, fonts, iconSize, iconStroke, space } from '@/src/theme/tokens';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

const RAIL = 56;
const DOT = 14;

/**
 * One item, emblem or talent on one hero (PLAN.md 8.9): what it costs and gives, every reason it suits this
 * hero (built from the hero's own skills), then the skills down a line, the ones it powers lit, and the
 * verdict in the poster face. The top row opens the thing's own page. It opens over the list it was picked from.
 */
export function MatchSheet({ ref, hero, thing, onOpen }: { ref: RefObject<BottomSheetModal | null>; hero: GuideHero; thing: GuideThing | null; onOpen: (thing: GuideThing) => void }) {
  // A sheet is drawn outside the page (at the app's root), so it brings the guide's data along.
  const guide = useGuideData();
  if (!thing) return <Sheet ref={ref} title="" hideHeader closable={false}><View /></Sheet>;
  const m = match(hero, thing);
  const v = verdict(hero, thing, m);
  const wasted = m.waste.length > 0;
  const why = reasons(hero, thing, m).slice(0, 3);
  const cost = thing.kind === 'ITEM' && thing.price ? `${thing.price.toLocaleString('en-US')} gold` : '';
  const gives = statLine(thing);
  return (
    <Sheet ref={ref} title={`${thing.name} on ${hero.name}`} hideHeader closable={false} stack="push">
     <GuideProvider guide={guide}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${thing.name}. Open its page`} onPress={() => onOpen(thing)} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
        <ThingIcon thing={thing} size={RAIL} />
        <View style={styles.flex}>
          <Text variant="heading">{thing.name}</Text>
          <Text muted>{thing.text}</Text>
        </View>
        <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
      {(!!cost || !!gives) && (
        <Text>
          {!!cost && <Text style={styles.cost}>{cost} </Text>}
          <Text muted>{gives}</Text>
        </Text>
      )}
      {why.length > 0 && (
        <View style={styles.block}>
          <Text variant="label" muted accessibilityRole="header">
            {`Why on ${hero.name}`}
          </Text>
          {why.map((line) => (
            <Text key={line} variant="subheading" style={styles.why}>
              {line}
            </Text>
          ))}
        </View>
      )}
      {/* One block, so the sheet's own spacing doesn't break the line between the skills. */}
      <View style={styles.block}>
      <Text variant="label" muted accessibilityRole="header" style={styles.by}>
        Skill by skill
      </Text>
      {m.rows.map((r, i) => {
        const on = r.on && !wasted;
        return (
          <View key={r.slot ?? 'basic'} style={styles.row} accessible accessibilityLabel={on ? `${rowName(r)}. ${r.text}` : `${rowName(r)}. Nothing.`}>
            <View style={styles.rail}>
              <View style={[styles.wire, i === 0 && styles.wireFirst, on && styles.wireOn]} />
              <View style={[styles.dot, on && styles.dotOn]} />
            </View>
            <View style={[styles.flex, !on && styles.off]}>
              <Text variant="subheading">{rowName(r)}</Text>
              {on && <Text muted>{r.text}</Text>}
            </View>
          </View>
        );
      })}
      <View style={styles.row}>
        <View style={styles.rail}>
          <View style={[styles.square, { backgroundColor: v.bad ? colors.danger : colors.text }]} />
        </View>
        <View style={styles.flex}>
          <Text fixed style={styles.verdict} color={v.bad ? colors.danger : colors.text}>
            {v.title}
          </Text>
          {!!v.reason && <Text muted>{v.reason}</Text>}
        </View>
      </View>
      </View>
     </GuideProvider>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: space.sm },
  pressed: { opacity: 0.7 },
  cost: { fontFamily: fonts.bold },
  block: { paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  why: { fontFamily: fonts.regular, marginTop: 6 },
  by: { marginBottom: space.sm },
  row: { flexDirection: 'row', gap: 14, minHeight: 40, paddingBottom: 10 },
  rail: { width: RAIL, alignItems: 'center', paddingTop: 13 },
  wire: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.border },
  wireFirst: { top: 13 },
  wireOn: { backgroundColor: colors.text },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: colors.track, backgroundColor: colors.surface },
  dotOn: { borderColor: colors.text, backgroundColor: colors.text },
  off: { opacity: 0.45 },
  square: { width: DOT, height: DOT, marginTop: 6 },
  verdict: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46 },
});
