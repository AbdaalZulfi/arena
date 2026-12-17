import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BottomSheetModal } from '@gorhom/bottom-sheet';

import { KIND_ORDER, useCardActions, useCards, useMyCards, type Card } from '@/src/core/cards/api';
import { ChallengeSheet } from '@/src/core/cards/Challenge';
import { CardViewer, type StageAction } from '@/src/core/cards/CardViewer';
import { KIND_COLOURS, PowerCard } from '@/src/core/cards/PowerCard';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { StateView } from '@/src/ui/StateView';
import { useToast } from '@/src/ui/Toast';
import { Text } from '@/src/ui/Text';

/**
 * Every power card there is, by kind (PLAN.md 3.9; user decision 2026-12-17: the library never shows who
 * holds what). Tap one to read it big. Two to a row on phones, more on wide screens.
 */
export function CardsScreen({ mineOnly = false }: { mineOnly?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const deck = useCards(leagueId);
  const mine = useMyCards(leagueId);
  const { pageWidth, gutter, wide } = useLayout();
  const [open, setOpen] = useState<Card | null>(null);
  const actions = useCardActions(leagueId);
  const toast = useToast();
  const rechargeSheet = useRef<BottomSheetModal>(null);
  const challengeSheet = useRef<BottomSheetModal>(null);
  const [recharging, setRecharging] = useState<number | null>(null);

  const columns = wide ? Math.max(3, Math.floor((pageWidth - gutter * 2) / 200)) : 2;
  const content = Math.min(pageWidth - gutter * 2, wide ? 1100 : 9999);
  const cardW = Math.floor((content - space.lg * (columns - 1)) / columns);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  if (deck.isPending) return <StateView loading />;
  if (deck.isError || !deck.data) return <StateView message="Couldn't load the cards." action={{ label: 'Try again', onPress: () => void deck.refetch() }} />;
  const myIds = new Map((mine.data ?? []).map((m) => [m.cardId, m.wonIn ?? null]));
  const shown = mineOnly ? deck.data.filter((c) => myIds.has(c.id)) : deck.data;
  /** Recharge (outside a game): one of your other cards is ready again. */
  const recharge = async (c: Card) => {
    setRecharging(c.id);
    try {
      const r = await actions.recharge(c.id);
      rechargeSheet.current?.dismiss();
      toast.show({ message: r.summary ?? `${c.name} is ready again.` });
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setRecharging(null);
    }
  };

  /** The viewer closes first: a sheet opened under its modal would stay hidden. */
  const thenOpen = (sheet: typeof rechargeSheet) => {
    setOpen(null);
    setTimeout(() => sheet.current?.present(), 250);
  };
  const action: StageAction | undefined = !mineOnly || !open ? undefined
    : open.key === 'recharge' && shown.length > 1 ? { label: 'Use Recharge', onPress: () => thenOpen(rechargeSheet) }
    : open.key === 'challenge' ? { label: 'Use Challenge', onPress: () => thenOpen(challengeSheet) }
    : undefined;

  const show = (c: Card) => {
    setOpen(c);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section, paddingHorizontal: gutter }}>
        <View style={[styles.page, { width: content }]}>
          <View style={styles.top}>
            <IconButton icon={ChevronLeft} label="Back" onPress={back} />
          </View>
          <Text fixed style={styles.title} accessibilityRole="header">{mineOnly ? 'My power cards' : 'Power cards'}</Text>
          <Text muted>
            {mineOnly
              ? shown.length === 0 ? 'None yet. Win a tournament with a card on the line.' : 'Only you can see these.'
              : `${deck.data.length} cards. Win them in tournaments.`}
          </Text>
          {KIND_ORDER.map((kind) => {
            const cards = shown.filter((c) => c.kind === kind);
            if (cards.length === 0) return null;
            return (
              <View key={kind} style={styles.section}>
                <View style={styles.kindHead}>
                  <Text fixed style={[styles.kind, { color: KIND_COLOURS[kind]!.ink }]}>{KIND_COLOURS[kind]!.label}</Text>
                  <Text muted variant="small">{cards.length === 1 ? '1 card' : `${cards.length} cards`}</Text>
                </View>
                <View style={[styles.grid, { gap: space.lg }]}>
                  {cards.map((c) => (
                    <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.name}. ${c.description}`} onPress={() => show(c)}
                      style={({ pressed }) => [{ width: cardW }, pressed && styles.pressed]}>
                      <PowerCard card={c} width={cardW} />
                      {mineOnly && myIds.get(c.id) && <Text variant="small" muted style={styles.caption} numberOfLines={1}>Won in {myIds.get(c.id)}</Text>}
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })}
          {mineOnly && (
            <Pressable accessibilityRole="link" onPress={() => router.push('/cards/all')} style={styles.allLink}>
              <Text style={styles.link}>See every card</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
      <CardViewer card={open} mine={mineOnly && open ? (myIds.get(open.id) ?? null) : undefined} onClose={() => setOpen(null)}
        action={action} />
      <ChallengeSheet ref={challengeSheet} />
      <Sheet ref={rechargeSheet} title="Recharge which card?">
        {shown.filter((c) => c.key !== 'recharge').map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Recharge ${c.name}`} disabled={recharging !== null}
            onPress={() => void recharge(c)} style={({ pressed }) => [styles.pickRow, (pressed || recharging === c.id) && styles.pressed]}>
            <PowerCard card={c} width={34} />
            <Text variant="subheading" style={styles.flex}>{c.name}</Text>
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { alignSelf: 'center', gap: space.sm },
  top: { marginLeft: -10, minHeight: space.touch },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52, color: colors.text, letterSpacing: 0.6 },
  section: { gap: space.md, marginTop: space.lg },
  kindHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: space.sm },
  kind: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  pressed: { opacity: 0.85 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  flex: { flex: 1 },
  caption: { marginTop: space.xs, textAlign: 'center' },
  allLink: { alignSelf: 'center', marginTop: space.section, minHeight: space.touch, justifyContent: 'center' },
  link: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
});
