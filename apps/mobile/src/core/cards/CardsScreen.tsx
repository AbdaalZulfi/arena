import { useRouter } from 'expo-router';
import { ChevronLeft, LibraryBig } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BottomSheetModal } from '@gorhom/bottom-sheet';

import { KIND_ORDER, useCards, useMyCards, usePacks, type Card, type Pack } from '@/src/core/cards/api';
import { ScratchPack } from '@/src/core/cards/ScratchPack';
import { UseCardSheet } from '@/src/core/cards/UseCardSheet';
import { CardViewer, type StageAction } from '@/src/core/cards/CardViewer';
import { CardBack, copyOf, type Finish, KIND_COLOURS, PowerCardLite } from '@/src/core/cards/PowerCard';
import { RaritySwitch } from '@/src/core/cards/RaritySwitch';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/**
 * mineOnly: My packs (owner 2026-12-18: one place, not "my cards" and a library): the packs you won to
 * scratch, then the cards you hold, by kind; the top right icon opens every card on its own page (a sheet
 * of twenty cards was heavy: owner 2026-12-18). Otherwise:
 * Every power card there is, by kind (PLAN.md 3.9; user decision 2026-12-17: the library never shows who
 * holds what; 2026-12-30: it shows that a card somebody else holds is taken, and a crown on yours). Tap one to read it big.
 * On top, and under the big one, a switch shows them all as the rare or the legendary one (owner 2027-01-02). Two to a row on phones, more on wide screens.
 */
export function CardsScreen({ mineOnly = false }: { mineOnly?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const deck = useCards(leagueId);
  const mine = useMyCards(leagueId);
  const { pageWidth, gutter, wide } = useLayout();
  const [openId, setOpenId] = useState<number | null>(null);
  const [look, setLook] = useState<Finish>('rare');
  const useSheet = useRef<BottomSheetModal>(null);
  const [using, setUsing] = useState<Card | null>(null);
  const packs = usePacks(mineOnly ? leagueId : null);
  const [scratching, setScratching] = useState<Pack | null>(null);

  const columns = wide ? Math.max(3, Math.floor((pageWidth - gutter * 2) / 200)) : 2;
  const content = Math.min(pageWidth - gutter * 2, wide ? 1100 : 9999);
  const cardW = Math.floor((content - space.lg * (columns - 1)) / columns);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  if (deck.isPending) return <StateView loading />;
  if (deck.isError || !deck.data) return <StateView message="Couldn't load the cards." action={{ label: 'Try again', onPress: () => void deck.refetch() }} />;
  const myIds = new Map((mine.data ?? []).map((m) => [m.cardId, m.wonIn ?? null]));
  // My packs: the copies you hold, rare or legendary. The library: all of them as the one the switch says.
  const copies = new Map((mine.data ?? []).map((m) => [m.cardId, m.rarity]));
  const all = deck.data.map((c) => copyOf(c, mineOnly ? copies.get(c.id) : look));
  const open = all.find((c) => c.id === openId) ?? null;
  const shown = mineOnly ? all.filter((c) => myIds.has(c.id)) : all;
  /**
   * A card of yours used outside a game (its play.timing): Use it opens its choices. The viewer closes
   * first, since a sheet opened under its modal would stay hidden.
   */
  const openUse = (c: Card) => {
    setUsing(c);
    setOpenId(null);
    setTimeout(() => useSheet.current?.present(), 250);
  };
  const action: StageAction | undefined = mineOnly && open && open.play.timing === 'outside' && !open.play.inMatch
    ? { label: 'Use', onPress: () => openUse(open) }
    : undefined;

  const show = (c: Card) => {
    setOpenId(c.id);
  };
  const sealed = (packs.data ?? []).filter((p) => p.openedAt == null);
  // The page as rows (a kind's heading, then its cards a row at a time), so only the rows on screen are
  // built: twenty cards at once made the page lag (owner 2026-12-18).
  type Line = { key: string; kind?: string; count?: number; cards?: Card[] };
  const lines: Line[] = [];
  for (const kind of KIND_ORDER) {
    const of = shown.filter((x) => x.kind === kind);
    if (of.length === 0) continue;
    lines.push({ key: `h-${kind}`, kind, count: of.length });
    for (let i = 0; i < of.length; i += columns) lines.push({ key: `${kind}-${i}`, cards: of.slice(i, i + columns) });
  }
  const renderLine = ({ item }: { item: Line }) =>
    item.cards ? (
      <View style={[styles.cards, { width: content }]}>
        {item.cards.map((x) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => show(x)}
            accessibilityLabel={`${x.name}${mineOnly ? `, ${x.rarity}` : ''}${mineOnly ? '' : myIds.has(x.id) ? ', yours' : x.taken ? ', taken' : ''}. ${x.description}`}
            style={({ pressed }) => [{ width: cardW }, pressed && styles.pressed]}>
            {/* In the library every card exists once (owner 2026-12-30): somebody else's is stamped Taken, never whose.
                Your own carry a faint crown watermark (he didn't want a "Yours" tag). */}
            <PowerCardLite card={x} width={cardW} taken={!mineOnly && x.taken && !myIds.has(x.id)} mine={!mineOnly && myIds.has(x.id)} />
            {mineOnly && myIds.get(x.id) && <Text variant="small" muted style={styles.caption} numberOfLines={1}>Won in {myIds.get(x.id)}</Text>}
          </Pressable>
        ))}
      </View>
    ) : (
      <View style={[styles.kindHead, styles.kindLine, { width: content }]}>
        <Text fixed style={[styles.kind, { color: KIND_COLOURS[item.kind!]!.ink }]}>{KIND_COLOURS[item.kind!]!.label}</Text>
        <Text muted variant="small">{item.count === 1 ? '1 card' : `${item.count} cards`}</Text>
      </View>
    );

  return (
    <View style={styles.root}>
      <FlatList
        data={lines}
        keyExtractor={(l) => l.key}
        renderItem={renderLine}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section, paddingHorizontal: gutter }}
        ListHeaderComponent={
          <View style={[styles.page, { width: content }]}>
            <View style={styles.top}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
              {mineOnly && <IconButton icon={LibraryBig} label="Every card" onPress={() => router.push('/cards/all')} />}
            </View>
            <Text fixed style={styles.title} accessibilityRole="header">{mineOnly ? 'My packs' : 'Power cards'}</Text>
            <Text muted>
              {mineOnly
                ? shown.length === 0 && sealed.length === 0 ? 'Nothing yet. Win a tournament for a pack.' : 'Only you can see these.'
                : `${deck.data.length} cards. Win them in tournaments.`}
            </Text>
            {!mineOnly && <View style={styles.look}><RaritySwitch on={look} onChange={setLook} /></View>}
            {sealed.length > 0 && (
              <View style={styles.section}>
                <View style={styles.kindHead}>
                  <Text fixed style={styles.kind}>To scratch</Text>
                  <Text muted variant="small">{sealed.length === 1 ? '1 pack' : `${sealed.length} packs`}</Text>
                </View>
                <View style={[styles.grid, { gap: space.lg }]}>
                  {sealed.map((p) => (
                    <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`A pack from ${p.title}. Scratch it`} onPress={() => setScratching(p)}
                      style={({ pressed }) => [{ width: cardW }, pressed && styles.pressed]}>
                      <CardBack width={cardW} />
                      <Text variant="small" muted style={styles.caption} numberOfLines={1}>{p.title}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>
        }
      />
      <CardViewer card={open} mine={mineOnly && open ? (myIds.get(open.id) ?? null) : undefined} onClose={() => setOpenId(null)}
        action={action} onRarity={mineOnly ? undefined : setLook} />
      <UseCardSheet ref={useSheet} card={using} />
      {scratching && leagueId !== null && (
        <ScratchPack leagueId={leagueId} pack={scratching} card={deck.data.find((x) => x.id === scratching.card.id)} onClose={() => setScratching(null)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { alignSelf: 'center', gap: space.sm },
  top: { marginLeft: -10, minHeight: space.touch, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52, color: colors.text, letterSpacing: 0.6 },
  look: { marginTop: space.md },
  section: { gap: space.md, marginTop: space.lg },
  kindHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: space.sm },
  kind: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cards: { flexDirection: 'row', gap: space.lg, alignSelf: 'center', marginTop: space.md },
  kindLine: { alignSelf: 'center', marginTop: space.lg },
  pressed: { opacity: 0.85 },
  caption: { marginTop: space.xs, textAlign: 'center' },
  allLink: { alignSelf: 'center', marginTop: space.section, minHeight: space.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
});
