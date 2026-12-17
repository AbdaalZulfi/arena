import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { Check, Swords } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCardActions, useChallengeOptions } from '@/src/core/cards/api';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Sheet } from '@/src/ui/Sheet';
import { useToast } from '@/src/ui/Toast';
import { Text } from '@/src/ui/Text';

/** A player's name in the current league, and their face. */
function usePeople() {
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const core = useLeagueCore(leagueId);
  const Avatar = current?.gameId ? gameModules[current.gameId]?.ProfileAvatar : undefined;
  const nameOf = (id: number) => core.data?.members.find((m) => m.userId === id)?.name ?? 'A player';
  return { leagueId, nameOf, Avatar };
}

/**
 * Challenge (PLAN.md 3.9, phase 5): pick a title someone else holds and play them for it, best of 3,
 * starting now. Only the title is on the line. Opens the challenge once it starts.
 */
export function ChallengeSheet({ ref }: { ref: RefObject<BottomSheetModal | null> }) {
  const router = useRouter();
  const toast = useToast();
  const { leagueId, nameOf, Avatar } = usePeople();
  const options = useChallengeOptions(leagueId);
  const actions = useCardActions(leagueId);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const targets = options.data?.targets ?? [];
  const reason = options.data?.reason ?? null;
  const target = targets.find((x) => x.titleId === picked) ?? null;

  const go = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const r = await actions.challenge(target.titleId);
      ref.current?.dismiss();
      toast.show({ message: r.summary });
      router.push(`/tournaments/${r.tournamentId}`);
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet ref={ref} title="Challenge whom?" onDismiss={() => setPicked(null)}>
      <Text muted>{reason ?? (targets.length === 0 ? 'Nobody else holds a title yet.' : 'Best of 3 for their title, starting now.')}</Text>
      {!reason &&
        targets.map((x) => {
          const on = picked === x.titleId;
          return (
            <Pressable key={x.titleId} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={`${x.title}, held by ${nameOf(x.holderId)}`} onPress={() => setPicked(x.titleId)}
              style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && styles.pressed]}>
              {Avatar && leagueId ? <Avatar leagueId={leagueId} userId={x.holderId} name={nameOf(x.holderId)} size={40} /> : null}
              <View style={styles.flex}>
                <Text variant="subheading" numberOfLines={1}>{x.title}</Text>
                <Text variant="small" muted numberOfLines={1}>{nameOf(x.holderId)}</Text>
              </View>
              {on && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          );
        })}
      {!reason && targets.length > 0 && (
        <Button title={target ? `Challenge ${nameOf(target.holderId)}` : 'Challenge'} onPress={() => void go()} busy={busy} disabled={!target} />
      )}
    </Sheet>
  );
}

/**
 * Your rematch for a title you lost to a Challenge (owner decision 2026-12-18): one, this season, best of
 * 3 against whoever holds it now. Nothing when you have none. titleId: only the rematch for that title.
 */
export function Rematches({ titleId, style }: { titleId?: number; style?: object }) {
  const router = useRouter();
  const toast = useToast();
  const { leagueId, nameOf } = usePeople();
  const options = useChallengeOptions(leagueId);
  const actions = useCardActions(leagueId);
  const [busy, setBusy] = useState<number | null>(null);
  const list = (options.data?.rematches ?? []).filter((r) => titleId === undefined || r.titleId === titleId);
  if (list.length === 0) return null;
  const blocked = options.data?.rematchReason ?? null;

  const call = async (id: number) => {
    setBusy(id);
    try {
      const t = await actions.rematch(id);
      router.push(`/tournaments/${t.id}`);
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.panels, style]}>
      {list.map((r) => (
        <View key={r.id} style={styles.panel}>
          <View style={styles.head}>
            <Swords size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
            <Text fixed style={styles.title} numberOfLines={2}>{`Win ${r.title} back`}</Text>
          </View>
          <Text muted>{blocked ?? 'One rematch this season, best of 3.'}</Text>
          <Button title={`Rematch ${nameOf(r.holderId)}`} onPress={() => void call(r.id)} busy={busy === r.id} disabled={!!blocked || busy !== null} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.sm, borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent' },
  rowOn: { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  flex: { flex: 1 },
  panels: { gap: space.md },
  panel: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, letterSpacing: 0.5 },
});
