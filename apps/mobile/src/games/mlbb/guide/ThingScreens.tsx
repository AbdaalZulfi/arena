import { kindName, label, thingGuide, type GuideThing } from '@arena/shared';
import { useRouter } from 'expo-router';
import { Check, Sparkles } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { GuidePage, HeroCell, Label, Line, Poster, guideHref, useColumn } from '@/src/games/mlbb/guide/parts';
import { useGuideData } from '@/src/games/mlbb/guide/useGuide';
import { SpellIcon } from '@/src/games/mlbb/spells/SpellIcon';
import { colors, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { Text } from '@/src/ui/Text';

const ITEM_GROUPS = ['Attack', 'Magic', 'Defence', 'Boots'];
const RUNE_GROUPS = ['EMBLEM', 'TALENT_1', 'TALENT_2', 'TALENT_3'];

/** Every item, by kind, with what it does in one line and its price (PLAN.md 8.9). */
export function ItemsScreen() {
  const router = useRouter();
  const { things } = useGuideData();
  return (
    <GuidePage title="Items">
      {ITEM_GROUPS.map((group, i) => (
        <View key={group}>
          <Label first={i === 0}>{group}</Label>
          {things
            .filter((t) => t.kind === 'ITEM' && t.category === group)
            .map((t) => (
              <Line key={t.key} icon={<ThingIcon thing={t} size={40} />} title={t.name} sub={t.text} side={t.price ? t.price.toLocaleString('en-US') : undefined} onPress={() => router.push(guideHref.thing(t.key))} />
            ))}
        </View>
      ))}
    </GuidePage>
  );
}

/** The seven emblems and every talent; one that does nothing in 1v1 says so in red. */
export function EmblemsScreen() {
  const router = useRouter();
  const { things } = useGuideData();
  return (
    <GuidePage title="Emblems">
      {RUNE_GROUPS.map((kind, i) => (
        <View key={kind}>
          <Label first={i === 0}>{kind === 'EMBLEM' ? 'Emblems' : kindName(kind)}</Label>
          {things
            .filter((t) => t.kind === kind)
            .map((t) => (
              <Line key={t.key} icon={<ThingIcon thing={t} size={40} />} title={t.name} sub={t.tags.dead ?? t.text} subColor={t.tags.dead ? colors.danger : undefined} onPress={() => router.push(guideHref.thing(t.key))} />
            ))}
        </View>
      ))}
    </GuidePage>
  );
}

/** The twelve battle spells, each in the game's own words (owner 2026-12-27). */
export function SpellsScreen() {
  const { spells } = useGuideData();
  return (
    <GuidePage title="Battle spells">
      {spells.length === 0 && <EmptyState icon={Sparkles} title="No battle spells yet" body="They arrive with the next sync." />}
      {spells.map((spell) => (
        <View key={spell.name} style={styles.spell}>
          <SpellIcon name={spell.name} size={44} />
          <View style={styles.flex}>
            <Text variant="subheading">{spell.name}</Text>
            <Text muted>{spell.text}</Text>
          </View>
        </View>
      ))}
    </GuidePage>
  );
}

const number = (n: number | null) => (n === null ? 'none' : n.toLocaleString('en-US'));

/**
 * For admins: every number of ours that the game states differently, to check in the game's shop
 * (owner 2026-12-27, after our list had Concentrated Energy without its lifesteal). The game's text can lag a patch too.
 */
export function DifferencesScreen() {
  const router = useRouter();
  const { differences } = useGuideData();
  return (
    <GuidePage title="Differs from the game">
      {differences.length === 0 && <EmptyState icon={Check} title="Our numbers match the game's" />}
      {differences.map((d) => (
        <Line
          key={`${d.thing.key}-${d.stat}`}
          icon={<ThingIcon thing={d.thing} size={40} />}
          title={d.thing.name}
          sub={`${d.stat}: ours ${number(d.ours)}, the game ${number(d.game)}`}
          onPress={() => router.push(guideHref.thing(d.thing.key))}
        />
      ))}
    </GuidePage>
  );
}

const GAP = 10;

/**
 * One item, emblem or talent (PLAN.md 8.9): what it does, what each number means, what it goes with, what
 * not to pair it with, and the heroes it powers most (each opens with this thing on them).
 */
export function ThingScreen({ thing }: { thing: GuideThing }) {
  const router = useRouter();
  const width = useColumn();
  const { things, pairs, entries, entry } = useGuideData();
  const page = useMemo(() => thingGuide(thing, things, pairs, entries.map((e) => e.guide)), [thing, things, pairs, entries]);
  const columns = Math.max(4, Math.floor((width + GAP) / (80 + GAP)));
  const cell = Math.floor((width - GAP * (columns - 1)) / columns);
  const link = (l: { thing: GuideThing; why: string }) => (
    <Line key={l.thing.key} icon={<ThingIcon thing={l.thing} size={44} />} title={l.thing.name} sub={l.why} onPress={() => router.push(guideHref.thing(l.thing.key))} />
  );
  return (
    <GuidePage>
      <ThingIcon thing={thing} size={88} />
      <View style={styles.name}>
        <Poster text={thing.name} width={width} max={72} min={34} />
      </View>
      <Text muted>{label(thing).replace(/\.$/, '')}</Text>
      <Text variant="subheading" style={styles.what}>
        {thing.text}
      </Text>
      {!!page.note && (
        <Text variant="subheading" color={colors.danger}>
          {page.note}
        </Text>
      )}
      {page.gives.length > 0 && <Label>Gives</Label>}
      {page.gives.map((g) => (
        <View key={g.value} style={styles.give}>
          <Text style={styles.value}>{g.value}</Text>
          <Text muted style={styles.flex}>
            {g.means}
          </Text>
        </View>
      ))}
      {!!thing.game && (thing.game.stats.length > 0 || !!thing.game.text) && (
        <>
          <Label>In the game’s words</Label>
          {thing.game.stats.length > 0 && <Text style={styles.words}>{thing.game.stats.join(', ')}</Text>}
          {!!thing.game.text && (
            <Text muted style={styles.words}>
              {thing.game.text}
            </Text>
          )}
        </>
      )}
      {page.goesWith.length > 0 && <Label>Goes with</Label>}
      {page.goesWith.map(link)}
      {page.avoid.length > 0 && <Label>Don’t pair with</Label>}
      {page.avoid.map(link)}
      {page.heroes.length > 0 && <Label>Powers these most</Label>}
      <View style={styles.grid}>
        {page.heroes.map((h) => {
          const e = entry(h.heroId);
          return e ? <HeroCell key={h.heroId} hero={e.hero} size={cell} onPress={() => router.push(guideHref.hero(h.heroId, thing.key))} /> : null;
        })}
      </View>
    </GuidePage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  name: { marginTop: 14, marginBottom: space.xs },
  what: { marginTop: 14, fontFamily: undefined },
  give: { flexDirection: 'row', gap: space.md, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  value: { width: 132, fontFamily: 'PulpDisplay-SemiBold' },
  words: { marginTop: 10 },
  spell: { flexDirection: 'row', gap: space.md, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, rowGap: 14, marginTop: space.md },
});
