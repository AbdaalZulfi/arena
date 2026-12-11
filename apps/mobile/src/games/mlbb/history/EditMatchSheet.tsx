import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type Hero = MlbbBootstrap['heroes'][number];
type Side = 1 | 2;

interface Draft {
  role: string | null;
  character1Id: number | null;
  character2Id: number | null;
  score1: number;
  score2: number;
  winnerId: number;
}

interface Props {
  ref: Ref<BottomSheetModal>;
  leagueId: number;
  boot: MlbbBootstrap;
  match: MlbbMatch | null;
  /** Open straight on the delete confirmation (from the swipe action). */
  confirmDelete: boolean;
}

/**
 * Admin fix from History (PLAN.md 8.5): the Face-off fields in a bottom sheet, prefilled. Save sends
 * only what changed (PATCH); Delete is a soft delete, so the match number stays taken.
 */
export function EditMatchSheet({ ref, leagueId, boot, match, confirmDelete }: Props) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const toast = useToast();
  const picker = useRef<BottomSheetModal>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picking, setPicking] = useState<Side>(1);
  const [confirming, setConfirming] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!match) return;
    setDraft({
      role: match.role ?? null,
      character1Id: match.character1Id ?? null,
      character2Id: match.character2Id ?? null,
      score1: match.score1,
      score2: match.score2,
      winnerId: match.winnerId,
    });
    setConfirming(confirmDelete);
    setError(null);
  }, [match, confirmDelete]);

  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} />
    ),
    [],
  );

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
    queryClient.invalidateQueries({ queryKey: ['mlbb', 'season', leagueId] });
  };

  const save = async () => {
    if (!match || !draft) return;
    const changes: Record<string, string | number> = {};
    if (draft.role && draft.role !== match.role) changes.role = draft.role;
    if (draft.character1Id && draft.character1Id !== match.character1Id) changes.character1Id = draft.character1Id;
    if (draft.character2Id && draft.character2Id !== match.character2Id) changes.character2Id = draft.character2Id;
    if (draft.score1 !== match.score1) changes.score1 = draft.score1;
    if (draft.score2 !== match.score2) changes.score2 = draft.score2;
    if (draft.winnerId !== match.winnerId) changes.winnerId = draft.winnerId;
    if (Object.keys(changes).length === 0) {
      close();
      return;
    }
    setBusy(true);
    setError(null);
    const { error: e } = await session.client.PATCH('/v1/mlbb/leagues/{leagueId}/matches/{matchId}', {
      params: { path: { leagueId, matchId: match.id } },
      body: changes,
    });
    setBusy(false);
    if (e) {
      setError((e as { error?: { message?: string } }).error?.message ?? "Couldn't save the changes.");
      return;
    }
    refresh();
    toast.show({ message: `Match ${match.matchNo} updated.` });
    close();
  };

  const remove = async () => {
    if (!match) return;
    setBusy(true);
    setError(null);
    const { response } = await session.client.DELETE('/v1/mlbb/leagues/{leagueId}/matches/{matchId}', {
      params: { path: { leagueId, matchId: match.id } },
    });
    setBusy(false);
    if (!response.ok) {
      setError("Couldn't delete the match.");
      return;
    }
    refresh();
    toast.show({ message: `Match ${match.matchNo} deleted.` });
    close();
  };

  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const heroOf = (id: number | null) => boot.heroes.find((h) => h.id === id) ?? null;
  const scoreMax = boot.core.game.definition.score.max;

  const side = (n: Side) => {
    if (!match || !draft) return null;
    const playerId = n === 1 ? match.player1Id : match.player2Id;
    const hero = heroOf(n === 1 ? draft.character1Id : draft.character2Id);
    const heroRole = hero ? boot.roles.find((r) => r.name === hero.primaryRole) : undefined;
    const score = n === 1 ? draft.score1 : draft.score2;
    const setScore = (v: number) => setDraft({ ...draft, [n === 1 ? 'score1' : 'score2']: v });
    const won = draft.winnerId === playerId;
    return (
      <View style={[styles.side, won && styles.sideWon]}>
        <Text variant="subheading" numberOfLines={1}>
          {nameOf(playerId)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hero ? `${nameOf(playerId)}'s hero: ${hero.name}. Change hero` : `Choose ${nameOf(playerId)}'s hero`}
          onPress={() => {
            setPicking(n);
            picker.current?.present();
          }}
          style={styles.heroRow}>
          {hero ? (
            <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, heroRole?.color)} icon={heroRole?.icon} size={44} portraitId={hero.hasPortrait ? hero.id : null} />
          ) : (
            <View style={styles.heroEmpty}>
              <Plus size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
            </View>
          )}
          <Text variant="label" muted={!hero} numberOfLines={1} style={styles.flex}>
            {hero?.name ?? 'Unknown hero'}
          </Text>
        </Pressable>
        <View style={styles.stepper}>
          <IconButton icon={Minus} label={`One kill less for ${nameOf(playerId)}`} disabled={score <= 0} onPress={() => setScore(score - 1)} />
          <Text variant="subheading" numeric style={styles.killValue}>
            {score}
          </Text>
          <IconButton icon={Plus} label={`One kill more for ${nameOf(playerId)}`} onPress={() => setScore(Math.min(Math.max(scoreMax, score), score + 1))} />
        </View>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: won }}
          accessibilityLabel={`${nameOf(playerId)} won`}
          onPress={() => setDraft({ ...draft, winnerId: playerId })}
          style={[styles.winnerBtn, won && styles.winnerBtnOn]}>
          <Text variant="label" style={{ fontFamily: fonts.bold }} color={won ? colors.winner : colors.textMuted}>
            {won ? '♛ Winner' : 'Mark winner'}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <>
      <BottomSheetModal
        ref={ref}
        snapPoints={confirming ? ['40%'] : ['88%']}
        enableDynamicSizing={false}
        backdropComponent={backdrop}
        backgroundStyle={styles.sheet}
        handleIndicatorStyle={styles.handle}>
        <View style={styles.header}>
          <Text variant="heading" style={styles.flex}>
            {match ? `Match ${match.matchNo}` : 'Match'}
          </Text>
          <IconButton icon={X} label="Close" onPress={close} />
        </View>

        {match && draft && !confirming && (
          <BottomSheetScrollView contentContainerStyle={styles.body}>
            <Text variant="label" muted>
              Round role
            </Text>
            <View style={styles.roles}>
              {boot.roles.map((r) => {
                const Icon = roleIcon(r.icon);
                const line = roleLine(roleFill(r.name, r.color));
                const on = draft.role === r.name;
                return (
                  <Pressable
                    key={r.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${r.name} round`}
                    onPress={() => setDraft({ ...draft, role: r.name })}
                    style={[styles.role, on && styles.roleOn]}>
                    <Icon size={iconSize.sm} strokeWidth={iconStroke} color={line} />
                    <Text variant="label" color={on ? colors.text : colors.textMuted}>
                      {r.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.sides}>
              {side(1)}
              {side(2)}
            </View>
          </BottomSheetScrollView>
        )}

        {match && confirming && (
          <View style={[styles.body, styles.flex]}>
            <Text variant="subheading">Delete match {match.matchNo}?</Text>
            <Text muted>
              It disappears from History and Stats. Its number stays taken, so later matches keep theirs.
            </Text>
          </View>
        )}

        <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
          {error && <Text color={colors.danger}>{error}</Text>}
          {confirming ? (
            <>
              <Button title="Delete match" kind="danger" onPress={remove} busy={busy} />
              <Button title="Keep it" kind="quiet" onPress={() => (confirmDelete ? close() : setConfirming(false))} />
            </>
          ) : (
            <>
              <Button title="Save changes" onPress={save} busy={busy} />
              <Button title="Delete match" kind="danger" onPress={() => setConfirming(true)} />
            </>
          )}
        </View>
      </BottomSheetModal>

      {match && draft && (
        <HeroPickerSheet
          ref={picker}
          heroes={boot.heroes}
          roles={boot.roles}
          roundRole={draft.role ?? boot.roles[0]?.name ?? ''}
          playerName={nameOf(picking === 1 ? match.player1Id : match.player2Id)}
          selectedId={picking === 1 ? draft.character1Id : draft.character2Id}
          onPick={(hero: Hero) => setDraft({ ...draft, [picking === 1 ? 'character1Id' : 'character2Id']: hero.id })}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: colors.surface, borderRadius: 0, borderTopLeftRadius: radius.surface, borderTopRightRadius: radius.surface },
  handle: { backgroundColor: colors.track },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.edge, paddingRight: space.sm },
  body: { paddingHorizontal: space.edge, paddingBottom: space.lg, gap: space.md },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  roleOn: { borderColor: colors.text },
  sides: { flexDirection: 'row', gap: space.sm },
  side: {
    flex: 1,
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  sideWon: { borderColor: colors.winnerEdge },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch },
  heroEmpty: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  killValue: { minWidth: 24, textAlign: 'center' },
  winnerBtn: {
    minHeight: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  winnerBtnOn: { borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  footer: { paddingHorizontal: space.edge, paddingTop: space.sm, gap: space.sm },
  flex: { flex: 1 },
});
