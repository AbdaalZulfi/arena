import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { Series } from '@/src/core/tournaments/api';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { useHand, usePickHero } from '@/src/games/mlbb/tournaments/api';
import { HeroChoices } from '@/src/games/mlbb/tournaments/HeroChoices';
import { colors, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

/**
 * The admin picks for players without a login, in a match between two others (they can't sign in to do
 * it themselves). Opened from the match's row in Rounds; a player with a login picks their own.
 */
export function PickForSheet({ leagueId, series, onClose }: { leagueId: number; series: Series; onClose: () => void }) {
  const sheet = useRef<BottomSheetModal>(null);
  const boot = useMlbbBootstrap(leagueId).data;
  const first = useHand(leagueId, series.id, series.player1Id ?? null, true);
  const second = useHand(leagueId, series.id, series.player2Id ?? null, true);
  const pick = usePickHero(leagueId);
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => sheet.current?.present(), []);

  const nameOf = (id: number | null | undefined) => boot?.core.members.find((m) => m.userId === id)?.name ?? '?';
  const loading = !boot || first.isPending || second.isPending;
  // One at a time: the first player who still needs a hero and has no login.
  const next = [
    { playerId: series.player1Id, hand: first.data?.hand },
    { playerId: series.player2Id, hand: second.data?.hand },
  ].find((h) => h.hand && h.hand.pickedHeroId == null);
  const heroes = (next?.hand?.heroIds ?? []).map((id) => boot?.heroes.find((h) => h.id === id)).filter((h): h is Hero => !!h);
  const choice = heroes.find((h) => h.id === chosen) ?? null;

  const lock = async () => {
    if (!choice || next?.playerId == null) return;
    setBusy(true);
    setError(null);
    const e = await pick(series.id, choice.id, next.playerId);
    setBusy(false);
    if (e) return setError(e);
    setChosen(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  return (
    <Sheet ref={sheet} title={next ? `Pick for ${nameOf(next.playerId)}` : `${nameOf(series.player1Id)} vs ${nameOf(series.player2Id)}`} onDismiss={onClose}>
      {loading ? (
        <Text muted>Loading…</Text>
      ) : next && boot ? (
        <View style={{ gap: space.lg }}>
          <HeroChoices boot={boot} heroes={heroes} chosenId={choice?.id ?? null} onChoose={setChosen} />
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title={choice ? `Lock in ${choice.name}` : 'Pick one'} disabled={!choice} busy={busy} onPress={() => void lock()} />
        </View>
      ) : (
        <Text muted>Waiting for them to pick on their own phones.</Text>
      )}
    </Sheet>
  );
}
