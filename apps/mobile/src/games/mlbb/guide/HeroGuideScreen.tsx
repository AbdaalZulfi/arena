import { heroGuide, skillLine, kindName, type GuideThing } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkillIcon, ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { MatchSheet } from '@/src/games/mlbb/guide/MatchSheet';
import { Label, Line, Poster, guideHref, useBack, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { HeroBanner } from '@/src/games/mlbb/guide/HeroBanner';
import { matchArtInk } from '@/src/games/mlbb/heroes/useArt';
import { useLayout } from '@/src/theme/layout';
import { colors, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

const ART = 340;

/**
 * A hero's page (PLAN.md 8.9): the painting and name as on the match page, the skills with what each
 * grows with (tap one for the game's own words), the items that power the hero most, the ones wasted here
 * and why, and the emblem and talents that fit. Tapping an item opens it on this hero.
 */
export function HeroGuideScreen({ entry, open }: { entry: GuideEntry; open?: string | undefined }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = useBack();
  const width = useColumn();
  const { things, thing, roles, artStyle } = useGuideData();
  const { hero, guide } = entry;
  const page = useMemo(() => heroGuide(guide, things), [guide, things]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [picked, setPicked] = useState<GuideThing | null>(open ? (thing(open) ?? null) : null);
  const sheet = useRef<BottomSheetModal>(null);
  const show = (t: GuideThing) => {
    setPicked(t);
    sheet.current?.present();
  };
  // Opened from an item's page: that item on this hero comes up by itself.
  useEffect(() => {
    if (!open || !thing(open)) return;
    // After the page has slid in: a sheet presented while the page is still arriving doesn't come up.
    const timer = setTimeout(() => sheet.current?.present(), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const role = roles.find((r) => r.name === hero.primaryRole);
  const RoleIcon = roleIcon(role?.icon);
  const artWidth = width + space.edge * 2;
  const { pageWidth } = useLayout();
  // On big screens the back button stays with the column, not out at the window's edge.
  const side = Math.max(0, (pageWidth - artWidth) / 2);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.section + space.md }}>
        <View style={[styles.art, { width: artWidth, height: ART + insets.top }]}>
          <HeroBanner hero={hero} ink={matchArtInk(artStyle)} width={artWidth} height={ART + insets.top} />
          <View style={[styles.name, { width }]}>
            <Poster text={hero.name} width={width} max={124} min={50} />
            <View style={styles.role}>
              <View style={[styles.badge, { backgroundColor: roleFill(hero.primaryRole, role?.color) }]}>
                <RoleIcon size={14} strokeWidth={2} color={colors.onColor} />
              </View>
              <Text muted>{hero.secondaryRole ? `${hero.primaryRole}, ${hero.secondaryRole}` : hero.primaryRole}</Text>
            </View>
          </View>
        </View>
        <View style={[styles.column, { width }]}>
          <Label first>Skills</Label>
          {guide.skills.map((s) => {
            const isOpen = expanded === s.slot;
            return (
              <Pressable key={s.slot} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={`${s.name}. ${skillLine(s)}`}
                onPress={() => setExpanded(isOpen ? null : s.slot)} style={({ pressed }) => [styles.skill, pressed && styles.pressed]}>
                <View style={styles.skillTop}>
                  <SkillIcon heroId={hero.id} slot={s.slot} iconAt={s.iconAt} size={44} />
                  <View style={styles.flex}>
                    <Text variant="subheading">{s.name}</Text>
                    {!!skillLine(s) && <Text muted>{skillLine(s)}</Text>}
                  </View>
                  <Text variant="label" muted numeric>
                    {s.cooldown ? `${s.cooldown}s` : s.kind === 'Passive' ? 'Passive' : ''}
                  </Text>
                </View>
                {isOpen && <Text style={styles.words}>{s.description}</Text>}
              </Pressable>
            );
          })}

          <Label>Fits</Label>
          {page.fits.map((p) => (
            <Line key={p.thing.key} icon={<ThingIcon thing={p.thing} size={44} />} title={p.thing.name} sub={p.why} onPress={() => show(p.thing)} />
          ))}

          {page.wasted.length > 0 && <Label>Wasted</Label>}
          {page.wasted.map((w) => (
            <View key={w.reason} style={styles.wasted}>
              <Text color={colors.danger}>{w.reason}</Text>
              <View style={styles.icons}>
                {w.picks.map((p) => (
                  <Pressable key={p.thing.key} accessibilityRole="button" accessibilityLabel={p.thing.name} hitSlop={2} onPress={() => show(p.thing)} style={({ pressed }) => pressed && styles.dim}>
                    <ThingIcon thing={p.thing} size={42} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}

          <Label>Emblem and talents</Label>
          {page.runes.map((p) => (
            <Line key={p.thing.key} icon={<ThingIcon thing={p.thing} size={44} />} title={p.thing.name} sub={p.why} side={kindName(p.thing.kind).replace(/^(First|Second) talent$/, 'Talent')} onPress={() => show(p.thing)} />
          ))}
        </View>
      </ScrollView>
      <View style={[styles.back, { top: insets.top + space.sm, left: side + space.sm }]}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <MatchSheet
        ref={sheet}
        hero={guide}
        thing={picked}
        onOpen={(t) => {
          sheet.current?.dismiss();
          router.push(guideHref.thing(t.key));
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
  name: { paddingBottom: space.sm },
  role: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  badge: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', backgroundColor: colors.overlay, borderRadius: 4 },
  skill: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: space.sm },
  skillTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { marginLeft: 44 + space.md },
  pressed: { backgroundColor: colors.surfaceRaised },
  wasted: { paddingVertical: space.md, gap: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icons: { flexDirection: 'row', gap: space.sm },
  dim: { opacity: 0.7 },
});
