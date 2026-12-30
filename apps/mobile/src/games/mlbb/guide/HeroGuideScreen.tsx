import { facing, heroGuide, type GuideThing } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Swords } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkillIcon, ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { HeroBanner } from '@/src/games/mlbb/guide/HeroBanner';
import { HeroListSheet, type HeroList } from '@/src/games/mlbb/guide/HeroSheets';
import { MatchSheet } from '@/src/games/mlbb/guide/MatchSheet';
import { Poster, guideHref, useBack, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { matchArtInk } from '@/src/games/mlbb/heroes/useArt';
import { useLayout } from '@/src/theme/layout';
import { colors, iconSize, iconStroke, radius, space, onFill } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

const ART = 336;
const PIC = 36;
/** As many pictures as a row holds on a phone. */
const PICS = 7;

/** The first of each group, then the second of each, so a row of pictures shows every group. */
function across<T>(groups: readonly (readonly T[])[], max: number): T[] {
  const out: T[] = [];
  for (let i = 0; out.length < max && groups.some((g) => g.length > i); i++) {
    for (const g of groups) {
      const x = g[i];
      if (x !== undefined && !out.includes(x) && out.length < max) out.push(x);
    }
  }
  return out;
}

/**
 * A hero's page (PLAN.md 8.9, owner 2026-12-25): the painting and name, the skills as a strip of pictures
 * under the name, then rows that each open one sheet: Build, Don't build, When you face them, Counters, Against
 * an enemy, Emblem. Everything on it is worked out from the hero's skills and the catalogue.
 */
export function HeroGuideScreen({ entry, open }: { entry: GuideEntry; open?: string | undefined }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  const { things, thing, pairs, answers, roles, artStyle, entries, entry: find } = useGuideData();
  const { hero, guide } = entry;
  const page = useMemo(() => heroGuide(guide, things, pairs), [guide, things, pairs]);
  const faced = useMemo(() => facing(guide, things, answers), [guide, things, answers]);
  const [list, setList] = useState<HeroList>('build');
  const [picked, setPicked] = useState<GuideThing | null>(open ? (thing(open) ?? null) : null);
  const lists = useRef<BottomSheetModal>(null);
  const item = useRef<BottomSheetModal>(null);
  const picker = useRef<BottomSheetModal>(null);
  const show = (k: HeroList) => {
    setList(k);
    lists.current?.present();
  };
  const showThing = (t: GuideThing) => {
    setPicked(t);
    item.current?.present();
  };
  const toFight = (enemyId: number) => {
    lists.current?.dismiss();
    router.push(guideHref.fight(entry.hero.id, enemyId));
  };
  const toPage = (t: GuideThing) => {
    lists.current?.dismiss();
    item.current?.dismiss();
    router.push(guideHref.thing(t.key));
  };
  // Opened from an item's page: that item on this hero comes up by itself.
  useEffect(() => {
    if (!open || !thing(open)) return;
    // After the page has slid in: a sheet presented while the page is still arriving doesn't come up.
    const timer = setTimeout(() => item.current?.present(), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const role = roles.find((r) => r.name === hero.primaryRole);
  const RoleIcon = roleIcon(role?.icon);
  const artWidth = width + space.edge * 2;
  const { pageWidth } = useLayout();
  // On big screens the back button and the role stay with the column, not out at the window's edge.
  const side = Math.max(0, (pageWidth - artWidth) / 2);
  const enemies = useMemo(() => entries.filter((e) => e.hero.id !== hero.id).map((e) => e.hero), [entries, hero.id]);

  const things7 = (list7: readonly GuideThing[]) => list7.map((t) => <ThingIcon key={t.key} thing={t} size={PIC} />);
  const build = [...page.damage, ...page.defence].slice(0, PICS).map((p) => p.thing);
  const skip = across(page.wasted.map((w) => w.picks.map((p) => p.thing)), PICS - 1);
  const answer = across(faced.map((g) => g.picks.map((x) => x.thing)), PICS - 1);
  // Who counters the hero first, then who it beats: the row shows a face from each.
  const rivals = across(
    // The ranked numbers' heroes once they are in (the sheet shows those); the game's own sentences' heroes until then.
    entry.counters.length > 0
      ? (['COUNTERED_BY', 'STRONG'] as const).map((kind) => entry.counters.filter((c) => c.kind === kind).map((c) => c.heroId))
      : [...entry.relations].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'WEAK' ? -1 : 1)).map((r) => r.heroIds),
    PICS - 1,
  )
    .map((id) => find(id)?.hero)
    .filter((h): h is NonNullable<typeof h> => !!h);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.section + space.md }}>
        <View style={[styles.art, { width: artWidth, height: ART + insets.top }]}>
          <HeroBanner hero={hero} ink={matchArtInk(artStyle)} width={artWidth} height={ART + insets.top} />
          <View style={[styles.name, { width }]}>
            <Poster text={hero.name} width={width} max={110} min={50} />
            <Pressable accessibilityRole="button" accessibilityLabel="Skills" onPress={() => show('skills')} style={({ pressed }) => [styles.skills, pressed && styles.dim]}>
              {guide.skills.map((s) => (
                <SkillIcon key={s.slot} heroId={hero.id} slot={s.slot} iconAt={s.iconAt} size={PIC} />
              ))}
            </Pressable>
          </View>
        </View>
        <View style={[styles.column, { width }]}>
          <Row label="Build" onPress={() => show('build')}>
            {things7(build)}
          </Row>
          {skip.length > 0 && (
            <Row label="Don’t build" onPress={() => show('skip')}>
              {things7(skip)}
            </Row>
          )}
          {answer.length > 0 && (
            <Row label={`When you face ${hero.name}`} onPress={() => show('facing')}>
              {things7(answer)}
            </Row>
          )}
          {rivals.length > 0 && (
            <Row label="Counters" onPress={() => show('counters')}>
              {rivals.map((h) => {
                const fill = roles.find((r) => r.name === h.primaryRole);
                return <HeroTile key={h.id} name={h.name} fill={roleFill(h.primaryRole, fill?.color)} icon={fill?.icon} size={PIC} portraitId={h.hasPortrait ? h.id : null} bare />;
              })}
            </Row>
          )}
          <Row label="Against an enemy" onPress={() => picker.current?.present()}>
            <View style={styles.pick}>
              <Swords size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
            </View>
            <Text>Pick one</Text>
          </Row>
          {page.runes.length > 0 && (
            <Row label="Emblem" onPress={() => show('emblem')}>
              {things7(page.runes.map((p) => p.thing))}
            </Row>
          )}
        </View>
      </ScrollView>
      <View style={[styles.back, { top: insets.top + space.sm, left: side + space.sm }]}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={hero.secondaryRole ? `${hero.primaryRole}, ${hero.secondaryRole}` : hero.primaryRole}
        style={[styles.role, { top: insets.top + space.sm + 6, right: side + 14, backgroundColor: roleFill(hero.primaryRole, role?.color) }]}>
        <RoleIcon size={18} strokeWidth={2} color={onFill(roleFill(hero.primaryRole, role?.color))} />
      </View>
      <HeroListSheet ref={lists} kind={list} entry={entry} page={page} faced={faced} onThing={showThing} onPage={toPage} onHero={toFight} />
      <MatchSheet ref={item} hero={guide} thing={picked} onOpen={toPage} />
      <HeroPickerSheet
        ref={picker}
        heroes={enemies}
        roles={roles}
        roundRole={null}
        playerName={hero.name}
        title={`${hero.name} against`}
        selectedId={null}
        onPick={(enemy) => {
          picker.current?.dismiss();
          router.push(guideHref.fight(hero.id, enemy.id));
        }}
      />
    </View>
  );
}

/** One row of the page: a small label, the pictures that say what is behind it, and a chevron. */
function Row({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <Text variant="label" muted>
          {label}
        </Text>
        <View style={styles.pics}>{children}</View>
      </View>
      <ChevronRight size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  column: { alignSelf: 'center' },
  art: { alignSelf: 'center', justifyContent: 'flex-end', alignItems: 'center', overflow: 'hidden' },
  name: { paddingBottom: space.sm },
  skills: { flexDirection: 'row', gap: space.sm, marginTop: 10, alignSelf: 'flex-start' },
  back: { position: 'absolute', backgroundColor: colors.overlay, borderRadius: 4 },
  role: { position: 'absolute', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pics: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: PIC, marginTop: 6, overflow: 'hidden' },
  pick: { width: PIC, height: PIC, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  pressed: { backgroundColor: colors.surfaceRaised },
  dim: { opacity: 0.7 },
});
