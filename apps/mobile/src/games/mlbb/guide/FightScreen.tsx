import { versus, type GuideThing } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { FightBanner } from '@/src/games/mlbb/guide/HeroBanner';
import { MatchSheet } from '@/src/games/mlbb/guide/MatchSheet';
import { Label, guideHref, useBack, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { matchArtInk } from '@/src/games/mlbb/heroes/useArt';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

const ART = 300;
const MINI = 28;

/**
 * One hero against one enemy (PLAN.md 8.9, owner 2026-12-25: "Arlott would have won if I built it
 * correctly"): five items for this fight, the hero's own damage first, then what answers the enemy (marked
 * with the enemy's face), and what to leave in the shop and why. Never boots. Tap the enemy to change them.
 */
export function FightScreen({ entry, enemy }: { entry: GuideEntry; enemy: GuideEntry }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  const { things, pairs, answers, roles, artStyle, entries } = useGuideData();
  const fight = useMemo(() => versus(entry.guide, enemy.guide, things, pairs, answers), [entry.guide, enemy.guide, things, pairs, answers]);
  const [picked, setPicked] = useState<GuideThing | null>(null);
  const item = useRef<BottomSheetModal>(null);
  const picker = useRef<BottomSheetModal>(null);
  const others = useMemo(() => entries.filter((e) => e.hero.id !== entry.hero.id).map((e) => e.hero), [entries, entry.hero.id]);
  const artWidth = width + space.edge * 2;
  const { pageWidth } = useLayout();
  const side = Math.max(0, (pageWidth - artWidth) / 2);
  const enemyRole = roles.find((r) => r.name === enemy.hero.primaryRole);
  // Both names in the poster face at one size: the longer one decides. Bebas capitals are about 0.42 wide.
  const longest = Math.max(entry.hero.name.length, enemy.hero.name.length);
  const size = Math.max(28, Math.min(64, Math.floor((width / 2 - 28) / (longest * 0.45))));
  const name = { fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 0.96) };
  const toPage = (t: GuideThing) => {
    item.current?.dismiss();
    router.push(guideHref.thing(t.key));
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.section + space.md }}>
        <View style={[styles.art, { width: artWidth, height: ART + insets.top }]}>
          <FightBanner left={entry.hero} right={enemy.hero} ink={matchArtInk(artStyle)} width={artWidth} height={ART + insets.top} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${enemy.hero.name}. Change the enemy`} onPress={() => picker.current?.present()} style={styles.change} />
          <View accessible accessibilityRole="header" accessibilityLabel={`${entry.hero.name} against ${enemy.hero.name}`} style={[styles.names, { width }]} pointerEvents="none">
            <Text fixed numberOfLines={1} style={name}>
              {entry.hero.name.toUpperCase()}
            </Text>
            <Text variant="label" muted>
              against
            </Text>
            <Text fixed numberOfLines={1} style={name}>
              {enemy.hero.name.toUpperCase()}
            </Text>
          </View>
        </View>
        <View style={[styles.column, { width }]}>
          <Label first>Build for this fight</Label>
          {fight.rows.map((r) => (
            <Pressable key={r.thing.key} accessibilityRole="button" accessibilityLabel={`${r.thing.name}. ${r.why}${r.forEnemy ? ` Because of ${enemy.hero.name}.` : ''}`}
              onPress={() => {
                setPicked(r.thing);
                item.current?.present();
              }}
              style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
              <ThingIcon thing={r.thing} size={44} />
              <View style={styles.flex}>
                <Text variant="subheading">{r.thing.name}</Text>
                <Text muted>{r.why}</Text>
              </View>
              {/* An item bought because of the enemy wears the enemy's face. */}
              <View style={styles.mini}>
                {r.forEnemy && (
                  <HeroTile name={enemy.hero.name} fill={roleFill(enemy.hero.primaryRole, enemyRole?.color)} icon={enemyRole?.icon} size={MINI} portraitId={enemy.hero.hasPortrait ? enemy.hero.id : null} bare />
                )}
              </View>
            </Pressable>
          ))}
          {fight.skip.length > 0 && <Label>Skip</Label>}
          {fight.skip.map((s) => (
            <View key={s.reason} style={styles.skip}>
              <Text color={colors.danger}>{s.reason}</Text>
              <View style={styles.icons}>
                {s.things.map((t) => (
                  <Pressable key={t.key} accessibilityRole="button" accessibilityLabel={t.name} hitSlop={2} onPress={() => toPage(t)} style={({ pressed }) => pressed && styles.dim}>
                    <ThingIcon thing={t} size={42} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.back, { top: insets.top + space.sm, left: side + space.sm }]}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <MatchSheet ref={item} hero={entry.guide} thing={picked} onOpen={toPage} />
      <HeroPickerSheet
        ref={picker}
        heroes={others}
        roles={roles}
        roundRole={null}
        playerName={entry.hero.name}
        title={`${entry.hero.name} against`}
        selectedId={enemy.hero.id}
        onPick={(next) => {
          picker.current?.dismiss();
          if (next.id !== enemy.hero.id) router.replace(guideHref.fight(entry.hero.id, next.id));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  column: { alignSelf: 'center' },
  art: { alignSelf: 'center', justifyContent: 'flex-end', alignItems: 'center', overflow: 'hidden' },
  change: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '46%' },
  names: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm, paddingBottom: space.sm },
  back: { position: 'absolute', backgroundColor: colors.overlay, borderRadius: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  mini: { width: MINI, height: MINI },
  pressed: { backgroundColor: colors.surfaceRaised },
  skip: { paddingVertical: space.md, gap: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icons: { flexDirection: 'row', gap: space.sm },
  dim: { opacity: 0.7 },
});
