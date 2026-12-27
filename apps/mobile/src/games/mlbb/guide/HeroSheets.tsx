import { kindName, skillLine, skillName, statLine, type GuideFacing, type GuideThing, type HeroGuide } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SkillIcon, ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { HeroCell, Line } from '@/src/games/mlbb/guide/parts';
import { GuideProvider, useGuideData, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { colors, fonts, space } from '@/src/theme/tokens';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/** The lists behind a hero's page, one sheet each. */
export type HeroList = 'build' | 'skip' | 'facing' | 'counters' | 'emblem' | 'skills';

const RAIL = 56;
const price = (thing: GuideThing) => (thing.price ? thing.price.toLocaleString('en-US') : undefined);

interface Props {
  ref: RefObject<BottomSheetModal | null>;
  kind: HeroList;
  entry: GuideEntry;
  page: HeroGuide;
  faced: GuideFacing[];
  /** An item, emblem or talent on this hero: why it suits them, skill by skill. */
  onThing: (thing: GuideThing) => void;
  /** An item's own page (an item that answers this hero is not about this hero's build). */
  onPage: (thing: GuideThing) => void;
  /** Another hero from the counters: this hero's build against them. */
  onHero: (heroId: number) => void;
}

/**
 * What a row of the hero's page opens (PLAN.md 8.9): Build (what goes with the hero, with stats and price),
 * Don't build (what is wasted, by reason), When you face them (what answers the hero), the one recommended
 * emblem with its talents, and the skills. One sheet, so only one is ever open.
 */
export function HeroListSheet({ ref, kind, entry, page, faced, onThing, onPage, onHero }: Props) {
  // A sheet is drawn outside the page (at the app's root), so it brings the guide's data along.
  const guide = useGuideData();
  const name = entry.hero.name;
  const title =
    kind === 'build' ? 'Build' : kind === 'skip' ? 'Don’t build' : kind === 'facing' ? `When you face ${name}` : kind === 'counters' ? 'Counters' : kind === 'emblem' ? 'Emblem' : 'Skills';
  return (
    <Sheet ref={ref} title={title} closable={false}>
      <GuideProvider guide={guide}>
        {/* One block, so the sheet's own spacing doesn't open the ledger's lines. */}
        <View>
          {kind === 'build' && <Build page={page} onThing={onThing} />}
          {kind === 'skip' && <Skip page={page} onThing={onThing} />}
          {kind === 'facing' && <Facing faced={faced} onPage={onPage} />}
          {kind === 'counters' && <Counters entry={entry} onHero={onHero} />}
          {kind === 'emblem' && <Emblem page={page} onThing={onThing} />}
          {kind === 'skills' && <Skills entry={entry} />}
        </View>
      </GuideProvider>
    </Sheet>
  );
}

/** A group's heading: a small muted word (Damage), or a whole sentence that is the reason (`says`). */
function Group({ children, first, color, says }: { children: string; first?: boolean; color?: string; says?: boolean }) {
  return (
    <Text variant={says ? 'body' : 'label'} color={color ?? colors.textMuted} accessibilityRole="header" style={[styles.group, first && styles.groupFirst, says && color === colors.text && styles.strong]}>
      {children}
    </Text>
  );
}

function Build({ page, onThing }: { page: HeroGuide; onThing: (thing: GuideThing) => void }) {
  const row = (thing: GuideThing) => (
    <Line key={thing.key} icon={<ThingIcon thing={thing} size={44} />} title={thing.name} sub={statLine(thing, 3) || thing.text} side={price(thing)} onPress={() => onThing(thing)} />
  );
  const damage = { title: 'Damage', picks: page.damage };
  const defence = { title: 'Defence', picks: page.defence };
  const parts = (page.defenceFirst ? [defence, damage] : [damage, defence]).filter((part) => part.picks.length > 0);
  return (
    <>
      {/* A tank's page leads with what keeps it standing. */}
      {parts.map((part, i) => (
        <View key={part.title}>
          <Group first={i === 0}>{part.title}</Group>
          {part.picks.map((p) => row(p.thing))}
        </View>
      ))}
      <Text variant="label" muted style={styles.note}>
        Who you face changes the defence. Pick them under Against an enemy.
      </Text>
    </>
  );
}

function Skip({ page, onThing }: { page: HeroGuide; onThing: (thing: GuideThing) => void }) {
  if (page.wasted.length === 0) return <Text muted>Nothing is wasted on this hero.</Text>;
  return (
    <>
      {page.wasted.map((w, i) => (
        <View key={w.reason}>
          <Group first={i === 0} color={colors.danger} says>
            {w.reason}
          </Group>
          <View style={styles.cells}>
            {w.picks.map((p) => (
              <Pressable key={p.thing.key} accessibilityRole="button" accessibilityLabel={p.thing.name} onPress={() => onThing(p.thing)} style={({ pressed }) => [styles.cell, pressed && styles.dim]}>
                <ThingIcon thing={p.thing} size={48} />
                <Text variant="small" muted numberOfLines={2} style={styles.cellName}>
                  {p.thing.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

function Facing({ faced, onPage }: { faced: GuideFacing[]; onPage: (thing: GuideThing) => void }) {
  return (
    <>
      {faced.map((g, i) => (
        <View key={g.fact}>
          <Group first={i === 0} color={colors.text} says>
            {g.says}
          </Group>
          {g.picks.map((x) => (
            <Line key={x.thing.key} icon={<ThingIcon thing={x.thing} size={44} />} title={x.thing.name} sub={x.why} side={price(x.thing)} onPress={() => onPage(x.thing)} />
          ))}
        </View>
      ))}
    </>
  );
}

/**
 * Who beats this hero and who it beats, as the game itself says (owner 2026-12-27): its own sentence and the
 * heroes it names. A hero opens this hero's build against them. No win rates: this teaches, it doesn't scout.
 */
function Counters({ entry, onHero }: { entry: GuideEntry; onHero: (heroId: number) => void }) {
  const { entry: find } = useGuideData();
  // Who counters the hero first: that is the question a player comes with.
  const lists = [...entry.relations].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'WEAK' ? -1 : 1));
  return (
    <>
      {lists.map((r, i) => {
        const heroes = r.heroIds.map((id) => find(id)).filter((e): e is GuideEntry => !!e);
        return (
          <View key={r.kind}>
            <Group first={i === 0}>{r.kind === 'WEAK' ? 'Countered by' : 'Strong against'}</Group>
            {!!r.text && <Text style={styles.says}>{r.text}</Text>}
            <View style={styles.faces}>
              {heroes.map((e) => (
                <HeroCell key={e.hero.id} hero={e.hero} size={72} onPress={() => onHero(e.hero.id)} />
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}

/** The one setup that fits: the emblem, and its three talents hanging off it. */
function Emblem({ page, onThing }: { page: HeroGuide; onThing: (thing: GuideThing) => void }) {
  const emblem = page.runes.find((p) => p.thing.kind === 'EMBLEM');
  const talents = page.runes.filter((p) => p.thing.kind !== 'EMBLEM');
  return (
    <>
      {emblem && (
        <Pressable accessibilityRole="button" accessibilityLabel={`${emblem.thing.name} emblem. ${emblem.why}`} onPress={() => onThing(emblem.thing)} style={({ pressed }) => [styles.emblem, pressed && styles.dim]}>
          <ThingIcon thing={emblem.thing} size={RAIL} />
          <View style={styles.flex}>
            <Text variant="heading">{emblem.thing.name}</Text>
            <Text muted>{emblem.why}</Text>
          </View>
        </Pressable>
      )}
      {talents.map((p, i) => (
        <Pressable key={p.thing.key} accessibilityRole="button" accessibilityLabel={`${kindName(p.thing.kind)}: ${p.thing.name}. ${p.why}`} onPress={() => onThing(p.thing)} style={({ pressed }) => [styles.talent, pressed && styles.dim]}>
          <View style={styles.rail}>
            <View style={[styles.wire, i === talents.length - 1 && styles.wireLast]} />
            <View style={styles.knot}>
              <ThingIcon thing={p.thing} size={40} />
            </View>
          </View>
          <View style={styles.flex}>
            <Text variant="label" muted>
              {kindName(p.thing.kind)}
            </Text>
            <Text variant="subheading">{p.thing.name}</Text>
            <Text muted>{p.why}</Text>
          </View>
        </Pressable>
      ))}
    </>
  );
}

function Skills({ entry }: { entry: GuideEntry }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  return (
    <>
      {entry.guide.skills.map((s) => {
        const open = expanded === s.slot;
        const line = skillLine(s);
        return (
          <Pressable key={s.slot} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${skillName(s)}. ${line}`}
            onPress={() => setExpanded(open ? null : s.slot)} style={({ pressed }) => [styles.skill, pressed && styles.pressed]}>
            <View style={styles.skillTop}>
              <SkillIcon heroId={entry.hero.id} slot={s.slot} iconAt={s.iconAt} size={44} />
              <View style={styles.flex}>
                <Text variant="subheading">{skillName(s)}</Text>
                {!!line && <Text muted>{line}</Text>}
              </View>
              {s.cooldown > 0 && (
                <Text variant="label" muted numeric>
                  {`${s.cooldown}s`}
                </Text>
              )}
            </View>
            {open && <Text style={styles.words}>{s.description}</Text>}
          </Pressable>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { marginTop: space.lg, paddingBottom: 2 },
  groupFirst: { marginTop: 0 },
  strong: { fontFamily: fonts.bold },
  note: { marginTop: space.lg },
  says: { marginTop: space.xs },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  cells: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, marginTop: space.sm },
  cell: { width: '25%', alignItems: 'center', gap: space.xs, paddingHorizontal: 2 },
  cellName: { textAlign: 'center' },
  dim: { opacity: 0.7 },
  pressed: { backgroundColor: colors.surfaceRaised },
  emblem: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  talent: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: space.lg },
  rail: { width: RAIL, alignItems: 'center', alignSelf: 'stretch', justifyContent: 'center' },
  wire: { position: 'absolute', top: -space.lg, bottom: 0, width: 2, backgroundColor: colors.track },
  wireLast: { bottom: '50%' },
  knot: { borderRadius: 24, borderWidth: 4, borderColor: colors.surface, backgroundColor: colors.surface },
  skill: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: space.sm },
  skillTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { marginLeft: 44 + space.md },
});
