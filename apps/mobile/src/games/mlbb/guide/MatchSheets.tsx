import { heroGuide, versus, type HandRate } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useMemo, useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { ThingIcon } from '@/src/games/mlbb/guide/GuideIcons';
import { Build, Counters, Emblem, Skills, Skip } from '@/src/games/mlbb/guide/HeroSheets';
import { Line } from '@/src/games/mlbb/guide/parts';
import { GuideProvider, type Guide, type GuideEntry } from '@/src/games/mlbb/guide/useGuide';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

const FACE = 64;

/** A hero's portrait from the guide's data. */
function Face({ entry, guide, size }: { entry: GuideEntry; guide: Guide; size: number }) {
  const look = guide.roles.find((r) => r.name === entry.hero.primaryRole);
  return <HeroTile bare name={entry.hero.name} fill={roleFill(entry.hero.primaryRole, look?.color)} icon={look?.icon} size={size} portraitId={entry.hero.hasPortrait ? entry.hero.id : null} />;
}

/**
 * Your hand, best first (owner 2026-12-27: "rank my hand with best to worst", "the hero avatar with the rank
 * on the image, and win rate on the right most, no need for the description"). The number is the hero's
 * record in this league's own 1v1 matches (owner 2026-12-28); a hero the league hasn't played shows the
 * game's ranked win rate instead, in grey. A tap chooses the hero, as in the hand.
 */
export function HandRankSheet({ ref, boot, rates, onPick }: { ref: RefObject<BottomSheetModal | null>; boot: MlbbBootstrap; rates: HandRate[]; onPick: (heroId: number) => void }) {
  return (
    <Sheet ref={ref} title="Your hand, best first" hideHeader closable={false}>
      <View>
        <View style={styles.heads}>
          <Text variant="small" muted accessibilityRole="header" style={styles.head}>
            Your hand, best first
          </Text>
          <Text variant="small" muted style={styles.head}>
            Win rate
          </Text>
        </View>
        {rates.map((r, i) => {
          const hero = boot.heroes.find((h) => h.id === r.heroId);
          if (!hero) return null;
          const look = boot.roles.find((x) => x.name === hero.primaryRole);
          const shownRate = r.rate === null ? null : r.league ? String(Math.round(r.rate * 100)) : (r.rate * 100).toFixed(1);
          const said = shownRate === null ? '' : r.league ? `, won ${shownRate} percent of ${r.games} here` : `, ${shownRate} percent in ranked games`;
          return (
            <Pressable key={hero.id} accessibilityRole="button" accessibilityLabel={`${i + 1}. ${hero.name}${said}`} onPress={() => onPick(hero.id)} style={({ pressed }) => [styles.rank, pressed && styles.pressed]}>
              <View style={styles.faceBox}>
                <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, look?.color)} icon={look?.icon} size={FACE} portraitId={hero.hasPortrait ? hero.id : null} />
                {/* The rank sits on the picture, on a dark foot so it reads on any painting. */}
                <View style={styles.foot} pointerEvents="none" />
                <Text fixed style={styles.place} pointerEvents="none">
                  {i + 1}
                </Text>
              </View>
              <Text fixed numberOfLines={1} style={[styles.poster, styles.flex]}>
                {hero.name.toUpperCase()}
              </Text>
              {shownRate !== null && (
                <Text fixed numeric style={styles.poster} color={r.league ? colors.text : colors.textMuted}>
                  {shownRate}
                  <Text variant="label" muted>
                    %
                  </Text>
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

type Tab = 'Fight' | 'Skills' | 'Build' | 'Skip' | 'Counters' | 'Emblem';

/**
 * A hero's details inside the match (owner 2026-12-27): opened by holding a hero of your hand, or a half whose
 * hero is in sight before the game starts. Tabs across (he preferred them to a rail down the side): Skills,
 * Build, Skip, Counters, Emblem, and Fight first when the other hero is known: `buyerId`'s five items against
 * this hero. Nothing here is about a pick that hasn't been shown.
 */
export function HeroTabsSheet({ ref, guide, heroId, buyerId, mine }: {
  ref: RefObject<BottomSheetModal | null>;
  guide: Guide | null;
  heroId: number | null;
  /** The hero on the other side, when it is in sight: their build against this one is the Fight tab. */
  buyerId: number | null;
  /** The other side is you: the Fight tab says "Your build". */
  mine: boolean;
}) {
  const entry = guide && heroId !== null ? guide.entry(heroId) : undefined;
  const buyer = guide && buyerId !== null ? guide.entry(buyerId) : undefined;
  return (
    <Sheet ref={ref} title={entry?.hero.name ?? 'Hero'} hideHeader closable={false}>
      {guide && entry ? (
        <GuideProvider guide={guide}>
          <Tabs key={`${entry.hero.id}-${buyer?.hero.id ?? 0}`} guide={guide} entry={entry} buyer={buyer} mine={mine} />
        </GuideProvider>
      ) : (
        <Text muted>No details for this hero yet.</Text>
      )}
    </Sheet>
  );
}

function Tabs({ guide, entry, buyer, mine }: { guide: Guide; entry: GuideEntry; buyer: GuideEntry | undefined; mine: boolean }) {
  const tabs: Tab[] = buyer ? ['Fight', 'Skills', 'Build', 'Skip', 'Counters', 'Emblem'] : ['Skills', 'Build', 'Skip', 'Counters', 'Emblem'];
  const [tab, setTab] = useState<Tab>(buyer ? 'Fight' : 'Build');
  const page = useMemo(() => heroGuide(entry.guide, guide.things, guide.pairs), [entry, guide]);
  const fight = useMemo(() => (buyer ? versus(buyer.guide, entry.guide, guide.things, guide.pairs, guide.answers) : null), [buyer, entry, guide]);
  return (
    <View>
      <View style={styles.top}>
        <Face entry={entry} guide={guide} size={56} />
        <View style={styles.flex}>
          <Text fixed accessibilityRole="header" numberOfLines={1} style={styles.name}>
            {entry.hero.name.toUpperCase()}
          </Text>
          <Text variant="small" muted style={styles.head}>
            {entry.hero.primaryRole}
          </Text>
        </View>
      </View>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }} onPress={() => setTab(t)} hitSlop={6} style={[styles.tab, t === tab && styles.tabOn]}>
            <Text variant="label" color={t === tab ? colors.text : colors.textMuted} style={styles.tabWord}>
              {t}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.body}>
        {tab === 'Fight' && fight && buyer && (
          <>
            <Text variant="small" muted style={styles.head}>
              {mine ? `Your build against ${entry.hero.name}` : `${buyer.hero.name} against ${entry.hero.name}`}
            </Text>
            {fight.rows.map((r) => (
              <Line key={r.thing.key} icon={<ThingIcon thing={r.thing} size={40} />} title={r.thing.name} sub={r.why} />
            ))}
            {fight.skip.map((s) => (
              <Text key={s.reason} color={colors.danger} style={styles.skip}>
                {s.reason}
              </Text>
            ))}
          </>
        )}
        {tab === 'Skills' && <Skills entry={entry} />}
        {tab === 'Build' && <Build page={page} note={false} />}
        {tab === 'Skip' && (page.wasted.length > 0 ? <Skip page={page} /> : <Text muted>Nothing is wasted on this hero.</Text>)}
        {tab === 'Counters' && (entry.counters.length > 0 || entry.relations.length > 0 ? <Counters entry={entry} /> : <Text muted>No numbers for this hero yet.</Text>)}
        {tab === 'Emblem' && <Emblem page={page} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heads: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  head: { letterSpacing: 0.4, fontFamily: fonts.bold },
  rank: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { opacity: 0.7 },
  faceBox: { width: FACE, height: FACE, borderRadius: 4, overflow: 'hidden' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 30, backgroundColor: 'rgba(17, 24, 39, 0.55)' },
  place: { position: 'absolute', left: 6, bottom: -1, fontFamily: fonts.display, fontSize: 32, lineHeight: 32, color: '#FFFFFF' },
  poster: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32 },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  name: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40 },
  tabs: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { paddingBottom: 9, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.text },
  tabWord: { fontFamily: fonts.bold },
  body: { marginTop: 14 },
  skip: { marginTop: space.md },
});
