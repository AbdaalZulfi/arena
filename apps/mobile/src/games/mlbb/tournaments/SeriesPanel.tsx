import { ChevronRight, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { canCharge, useTournaments, type Series } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useHand, usePickHero } from '@/src/games/mlbb/tournaments/api';
import { colors, radius, space } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

function tile(boot: MlbbBootstrap, hero: Hero, size: number) {
  const look = boot.roles.find((r) => r.name === hero.primaryRole);
  return (
    <HeroTile bare name={hero.name} fill={roleFill(hero.primaryRole, look?.color)} size={size}
      portraitId={hero.hasPortrait ? hero.id : null} />
  );
}

/**
 * The bottom of a Your turn card: Pick opens the match page, where you pick (owner 2026-12-18: no pick
 * sheet, one place for a match); once you've locked in, the card shows your hero (only to you) with
 * Change; once both are in, Play. All three open the match page. The opponent's hero never shows here.
 */
export function SeriesPanel({ leagueId, series, myId, opponentName, onPlay }: {
  leagueId: number;
  series: Series;
  myId: number;
  opponentName: string;
  onPlay: () => void;
}) {
  const boot = useMlbbBootstrap(leagueId);
  // The Joust: while your Charge can still be called here your heroes stay unseen, so they aren't asked for.
  const tournament = useTournaments(leagueId).data?.find((t) => t.series.some((x) => x.id === series.id));
  const charging = !!tournament && canCharge(tournament, series, myId);
  const hand = useHand(leagueId, series.id, myId, !!tournament && !charging);
  const { me } = useSession();
  // The admin plays someone without a login: their hand stays hidden, and Arena picks one of it for them.
  const opponentId = series.player1Id === myId ? series.player2Id : series.player1Id;
  const askOpponent = me?.role === 'ADMIN' && hand.data?.hand?.opponentPicked === false;
  const opponentHand = useHand(leagueId, series.id, opponentId ?? null, askOpponent);
  const pick = usePickHero(leagueId);
  const [blindBusy, setBlindBusy] = useState<boolean>(false);
  if (charging) {
    return (
      <View style={styles.panel}>
        <Text variant="small" muted style={styles.flex} numberOfLines={2}>Your Charge is ready.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Play against ${opponentName}. Your Charge is ready`} onPress={onPlay}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
          <Text variant="label" color={colors.onAccent} numberOfLines={1}>Play</Text>
          <ChevronRight size={16} strokeWidth={2.5} color={colors.onAccent} />
        </Pressable>
      </View>
    );
  }
  const data = hand.data?.hand;
  if (!boot.data || !data) return <View style={styles.panel} />;
  const b = boot.data;
  const mine = b.heroes.find((h) => h.id === data.pickedHeroId) ?? null;
  const both = !!mine && data.opponentPicked;
  const wait = data.waitForOpponent;

  const pickBlind = async () => {
    if (opponentId == null) return;
    setBlindBusy(true);
    await pick(series.id, null, opponentId);
    setBlindBusy(false);
  };
  const blind = !!mine && askOpponent && opponentHand.data?.code === 'OPPONENT_HAND';

  return (
      <View style={styles.panel}>
        {mine ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={`${mine.name}. ${both ? 'Locked in' : 'Change your hero'}`} disabled={both} onPress={onPlay}>
              {tile(b, mine, 40)}
            </Pressable>
            <View style={styles.flex}>
              <Text variant="label" numberOfLines={1}>
                {mine.name}
              </Text>
              <Text variant="small" muted numberOfLines={1}>
                {both ? 'Both in. Ready to play.' : blind ? 'No login' : `Waiting for ${opponentName}`}
              </Text>
            </View>
            {both ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Play against ${opponentName}`} onPress={onPlay}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                <Play size={14} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
                <Text variant="label" color={colors.onAccent}>Play</Text>
              </Pressable>
            ) : blind ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Let Arena pick for ${opponentName}`} accessibilityState={{ busy: blindBusy }} disabled={blindBusy}
                onPress={() => void pickBlind()} style={({ pressed }) => [styles.primary, (pressed || blindBusy) && styles.pressed]}>
                <Text variant="label" color={colors.onAccent}>Pick for them</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Change your hero" onPress={onPlay}
                style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
                <Text variant="label">Change</Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <Text variant="small" muted style={styles.flex} numberOfLines={1}>
              {wait ? `${opponentName} picks first.` : data.opponentPicked ? `${opponentName} is locked in.` : `${opponentName} hasn't picked.`}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Pick your hero" onPress={onPlay}
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text variant="label" color={colors.onAccent} numberOfLines={1}>Pick</Text>
              <ChevronRight size={16} strokeWidth={2.5} color={colors.onAccent} />
            </Pressable>
          </>
        )}
      </View>
  );
}

const styles = StyleSheet.create({
  panel: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md, borderRadius: radius.control, backgroundColor: colors.overlay },
  flex: { flex: 1 },
  primary: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 40, paddingHorizontal: space.lg, borderRadius: radius.control, backgroundColor: colors.accent },
  quiet: { height: 40, paddingHorizontal: space.lg, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
