import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Check, ChevronRight, Play } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Series } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useHand, usePickHero } from '@/src/games/mlbb/tournaments/api';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { roleFill } from '@/src/ui/roleIcons';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

function tile(boot: MlbbBootstrap, hero: Hero, size: number, extra?: { selected?: boolean }) {
  const look = boot.roles.find((r) => r.name === hero.primaryRole);
  return (
    <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, look?.color)} icon={look?.icon} size={size}
      portraitId={hero.hasPortrait ? hero.id : null} selected={extra?.selected} />
  );
}

/**
 * The bottom of a Your turn card (user decision 2026-12-14): Pick your hero opens a sheet with your
 * three; once you've locked in, the card shows your hero (only to you) with Change; once both are in,
 * Play. The opponent's hero never shows here.
 */
export function SeriesPanel({ leagueId, series, myId, opponentName, onPlay }: {
  leagueId: number;
  series: Series;
  myId: number;
  opponentName: string;
  onPlay: () => void;
}) {
  const boot = useMlbbBootstrap(leagueId);
  const hand = useHand(leagueId, series.id, myId, true);
  const pick = usePickHero(leagueId);
  const sheet = useRef<BottomSheetModal>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const data = hand.data?.hand;
  if (!boot.data || !data) return <View style={styles.panel} />;
  const b = boot.data;
  const heroes = data.heroIds.map((id) => b.heroes.find((h) => h.id === id)).filter((h): h is Hero => !!h);
  const mine = b.heroes.find((h) => h.id === data.pickedHeroId) ?? null;
  const both = !!mine && data.opponentPicked;
  const choice = heroes.find((h) => h.id === (chosen ?? data.pickedHeroId)) ?? null;

  const open = () => {
    setChosen(data.pickedHeroId ?? null);
    setError(null);
    sheet.current?.present();
  };
  const lock = async () => {
    if (!choice) return;
    setBusy(true);
    const e = await pick(series.id, choice.id, myId);
    setBusy(false);
    if (e) return setError(e);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    sheet.current?.dismiss();
  };

  return (
    <>
      <View style={styles.panel}>
        {mine ? (
          <>
            {tile(b, mine, 40)}
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={1}>
                {mine.name}
              </Text>
              <Text variant="small" muted numberOfLines={1}>
                {both ? 'Both in. Ready to play.' : `Waiting for ${opponentName}`}
              </Text>
            </View>
            {both ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Play against ${opponentName}`} onPress={onPlay}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                <Play size={14} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
                <Text variant="label" color={colors.onAccent}>Play</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Change your hero" onPress={open}
                style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
                <Text variant="label">Change</Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <Text variant="small" muted style={styles.flex} numberOfLines={1}>
              {data.opponentPicked ? `${opponentName} is locked in.` : `${opponentName} hasn't picked.`}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Pick your hero" onPress={open}
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text variant="label" color={colors.onAccent} numberOfLines={1}>Pick your hero</Text>
              <ChevronRight size={16} strokeWidth={2.5} color={colors.onAccent} />
            </Pressable>
          </>
        )}
      </View>

      <Sheet ref={sheet} title="Pick your hero">
        <Text variant="small" muted>
          {`${series.role ?? 'This'} round · only you see these three`}
        </Text>
        <View style={styles.cards}>
          {heroes.map((h) => {
            const on = h.id === choice?.id;
            return (
              <Pressable key={h.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={h.name}
                onPress={() => {
                  setChosen(h.id);
                  Haptics.selectionAsync().catch(() => undefined);
                }}
                style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && styles.pressed]}>
                {tile(b, h, 92)}
                <Text variant="label" numberOfLines={1} style={styles.center}>
                  {h.name}
                </Text>
                {on && (
                  <View style={styles.tick}>
                    <Check size={13} strokeWidth={3} color={colors.onAccent} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        <Text variant="small" muted style={styles.center}>
          You can change it until both of you are in.
        </Text>
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title={choice ? `Lock in ${choice.name}` : 'Pick one'} disabled={!choice} busy={busy} onPress={() => void lock()} />
      </Sheet>
    </>
  );
}

/** A played match's two heroes (Played history): the winner's with ♛, the loser's greyed. */
export function PlayedHeroes({ leagueId, series }: { leagueId: number; series: Series }) {
  const boot = useMlbbBootstrap(leagueId);
  if (!boot.data) return null;
  const b = boot.data;
  const last = [...series.matchIds].reverse().map((id) => b.matches.find((m) => m.id === id)).find((m) => !!m);
  if (!last) return null;
  const heroOf = (playerId: number | null | undefined) => {
    const cid = last.player1Id === playerId ? last.character1Id : last.character2Id;
    return b.heroes.find((h) => h.id === cid) ?? null;
  };
  const loserId = series.winnerId === series.player1Id ? series.player2Id : series.player1Id;
  const winner = heroOf(series.winnerId);
  const loser = heroOf(loserId);
  return (
    <View style={styles.pair}>
      {winner && (
        <View>
          <Text fixed style={styles.crown}>♛</Text>
          {tile(b, winner, 40)}
        </View>
      )}
      {loser && <View style={styles.lost}>{tile(b, loser, 32)}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md, borderRadius: radius.control, backgroundColor: 'rgba(17,24,39,0.72)' },
  flex: { flex: 1 },
  primary: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 40, paddingHorizontal: space.lg, borderRadius: radius.control, backgroundColor: colors.accent },
  quiet: { height: 40, paddingHorizontal: space.lg, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  cards: { flexDirection: 'row', gap: space.sm },
  card: { flex: 1, alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.control, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: 'transparent' },
  cardOn: { borderColor: colors.text },
  tick: { position: 'absolute', top: space.xs, right: space.xs, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  crown: { color: colors.winner, fontFamily: fonts.bold, fontSize: 14, lineHeight: 16, textAlign: 'center', marginBottom: -2 },
  lost: { opacity: 0.4 },
});
