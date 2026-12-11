import { formatWinPct, headToHead, playerLine, type StatsMatch } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronLeft, Dices, Minus, Plus } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { addMatchToCache, newKey, removeMatchFromCache, saveQueue, sendMatch } from '@/src/games/mlbb/saves';
import type { FaceOffProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

type Hero = MlbbBootstrap['heroes'][number];
type Side = 'left' | 'right';

const UNDO_MS = 10_000;

/** MLBB Face-off (PLAN.md 8.2): two plates facing each other, then Save match. */
export function FaceOffScreen({ leagueId, params }: FaceOffProps) {
  const boot = useMlbbBootstrap(leagueId);
  const router = useRouter();
  if (!boot.data) return <StateView loading />;
  const left = boot.data.core.members.find((m) => String(m.userId) === params.left);
  const right = boot.data.core.members.find((m) => String(m.userId) === params.right);
  if (!left || !right || !params.role)
    return (
      <StateView
        icon={Dices}
        title="This draw is out of date"
        message="Players or roles have changed."
        action={{ label: 'Back to the wheel', onPress: () => router.replace('/') }}
      />
    );
  return <FaceOff leagueId={leagueId} boot={boot.data} roleName={params.role} leftId={left.userId} rightId={right.userId} />;
}

interface FaceOffInnerProps {
  leagueId: number;
  boot: MlbbBootstrap;
  roleName: string;
  leftId: number;
  rightId: number;
}

function FaceOff({ leagueId, boot, roleName, leftId, rightId }: FaceOffInnerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { session } = useSession();
  const picker = useRef<BottomSheetModal>(null);
  const key = useRef<string>(newKey()); // one Idempotency-Key per match: retries never duplicate
  const [heroes, setHeroes] = useState<Record<Side, Hero | null>>({ left: null, right: null });
  const [kills, setKills] = useState<Record<Side, number>>({ left: 0, right: 0 });
  const [winner, setWinner] = useState<Side | null>(null);
  const [picking, setPicking] = useState<Side>('left');
  const reopenFor = useRef<Side | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const scoreMax = boot.core.game.definition.score.max;
  const matches: StatsMatch[] = useMemo(
    () => boot.matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null })),
    [boot],
  );
  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const ids: Record<Side, number> = { left: leftId, right: rightId };
  const h2h = headToHead(matches, leftId, rightId);
  const nextNo = Math.max(0, ...boot.matches.map((m) => m.matchNo)) + 1;
  const role = boot.roles.find((r) => r.name === roleName);
  const RoleIcon = roleIcon(role?.icon);
  const roleColor = roleLine(roleFill(roleName, role?.color));
  const ready = !!heroes.left && !!heroes.right && !!winner;

  // Plates share the width with the "vs" column.
  const plateWidth = Math.floor((width - space.edge * 2 - 44 - space.sm * 2) / 2);
  const slot = Math.min(128, plateWidth - space.lg * 2);
  // Narrow plates (small phones, split screen): no record line, and the name is the winner control.
  const compact = plateWidth < 130;

  const openPicker = (side: Side) => {
    setPicking(side);
    picker.current?.present();
  };

  const onPick = (hero: Hero) => {
    const next = { ...heroes, [picking]: hero };
    setHeroes(next);
    const other: Side = picking === 'left' ? 'right' : 'left';
    // PLAN.md 8.3: reopen for the other player once this sheet has closed.
    reopenFor.current = next[other] ? null : other;
  };

  /** Back to Play; works even when Face-off was opened directly (no screen behind it). */
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const save = async () => {
    if (!ready || !heroes.left || !heroes.right || !winner) return;
    setSaving(true);
    setError(null);
    const body = {
      role: roleName,
      player1Id: leftId,
      character1Id: heroes.left.id,
      player2Id: rightId,
      character2Id: heroes.right.id,
      winnerId: ids[winner],
      score1: kills.left,
      score2: kills.right,
    };
    const { outcome, match } = await sendMatch(session, leagueId, body, key.current);
    setSaving(false);
    const winnerName = nameOf(ids[winner]);

    if (outcome.kind === 'saved' && match) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      addMatchToCache(queryClient, leagueId, match);
      queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
      toast.show({
        message: `Match ${match.matchNo} saved. ${winnerName} wins.`,
        duration: UNDO_MS,
        action: { label: 'Undo', onPress: () => undo(match.id) },
      });
      leave();
      return;
    }
    if (outcome.kind === 'offline' || outcome.kind === 'signedOut') {
      saveQueue.add({ key: key.current, leagueId, body });
      toast.show({ message: 'Saved on this phone, will sync.' });
      leave();
      return;
    }
    if (outcome.kind === 'rejected') setError(outcome.message);
  };

  const undo = async (matchId: number) => {
    const { response } = await session.client.DELETE('/v1/mlbb/leagues/{leagueId}/matches/{matchId}/undo', {
      params: { path: { leagueId, matchId } },
    });
    if (response.ok) {
      removeMatchFromCache(queryClient, leagueId, matchId);
      queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
      toast.show({ message: 'Match undone.' });
    } else {
      toast.show({ message: 'Too late to undo. The admin can delete it from History.' });
    }
  };

  const status = !heroes.left || !heroes.right ? 'Lock in both heroes.' : !winner ? (compact ? 'Tap a name to pick the winner.' : 'Mark the winner.') : 'Ready to save.';

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back to the draw" onPress={leave} />
        <View style={styles.flex}>
          <Text variant="heading">Match {nextNo}</Text>
          <View style={styles.roleLine}>
            <RoleIcon size={iconSize.sm} strokeWidth={iconStroke} color={roleColor} />
            <Text variant="label" color={roleColor}>
              {roleName} round
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.plates}>
        {(['left', 'right'] as const).map((side, i) => {
          const id = ids[side];
          const line = playerLine(matches, id);
          const hero = heroes[side];
          const heroStyle = hero ? boot.roles.find((r) => r.name === hero.primaryRole) : undefined;
          const isWinner = winner === side;
          const dimmed = winner !== null && !isWinner;
          const plate = (
            <View
              key={side}
              style={[styles.plate, { width: plateWidth }, isWinner && styles.plateWinner, dimmed && styles.dimmed]}>
              {compact ? (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isWinner }}
                  accessibilityLabel={`${nameOf(id)} won`}
                  accessibilityHint="Tap to pick the winner"
                  onPress={() => setWinner(isWinner ? null : side)}
                  hitSlop={8}
                  style={styles.nameButton}>
                  <Text variant="subheading" numberOfLines={1} color={isWinner ? colors.winner : undefined}>
                    {isWinner ? '♛ ' : ''}
                    {nameOf(id)}
                  </Text>
                </Pressable>
              ) : (
                <>
                  <Text variant="subheading" numberOfLines={1}>
                    {nameOf(id)}
                  </Text>
                  <Text variant="small" muted numeric numberOfLines={1}>
                    {line.wins}W {line.losses}L · {formatWinPct(line.wins, line.played)}
                  </Text>
                </>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hero ? `${nameOf(id)}'s hero: ${hero.name}. Change hero` : `Choose ${nameOf(id)}'s hero`}
                onPress={() => openPicker(side)}
                style={[styles.slot, { width: slot, height: slot }, !hero && styles.slotEmpty]}>
                {hero ? (
                  <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, heroStyle?.color)} icon={heroStyle?.icon} size={slot} portraitId={hero.hasPortrait ? hero.id : null} />
                ) : (
                  <>
                    <Plus size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
                    <Text variant={slot < 96 ? "small" : "label"} muted numberOfLines={1} style={styles.slotLabel}>
                      {slot < 96 ? "Hero" : "Choose hero"}
                    </Text>
                  </>
                )}
              </Pressable>
              <Text variant="label" numberOfLines={1} muted={!hero}>
                {hero?.name ?? '\u00A0'}
              </Text>

              <View style={styles.stepper} accessibilityLabel={`${nameOf(id)} kills`}>
                <IconButton
                  icon={Minus}
                  label={`One kill less for ${nameOf(id)}`}
                  disabled={kills[side] <= 0}
                  onPress={() => setKills((k) => ({ ...k, [side]: Math.max(0, k[side] - 1) }))}
                />
                <Text variant="heading" numeric style={styles.killValue} accessibilityLabel={`${kills[side]} kills`}>
                  {kills[side]}
                </Text>
                <IconButton
                  icon={Plus}
                  label={`One kill more for ${nameOf(id)}`}
                  disabled={kills[side] >= scoreMax}
                  onPress={() => setKills((k) => ({ ...k, [side]: Math.min(scoreMax, k[side] + 1) }))}
                />
              </View>

              {!compact && (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isWinner }}
                  accessibilityLabel={`${nameOf(id)} won`}
                  onPress={() => setWinner(side)}
                  style={[styles.winnerBtn, isWinner && styles.winnerBtnOn]}>
                  <Text variant="label" style={{ fontFamily: fonts.bold }} color={isWinner ? colors.winner : colors.textMuted}>
                    {isWinner ? '♛ Winner' : 'Mark winner'}
                  </Text>
                </Pressable>
              )}
            </View>
          );
          return i === 0 ? (
            [
              plate,
              <View key="vs" style={styles.vs}>
                <Text variant="title" muted>
                  vs
                </Text>
                <Text variant="small" muted numeric accessibilityLabel={`Head to head ${h2h.aWins} to ${h2h.bWins}`}>
                  {h2h.aWins}–{h2h.bWins}
                </Text>
              </View>,
            ]
          ) : (
            plate
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text variant="label" muted={!error} color={error ? colors.danger : undefined}>
          {error ?? status}
        </Text>
        <Button title="Save match" onPress={save} disabled={!ready} busy={saving} />
      </View>

      <HeroPickerSheet
        ref={picker}
        heroes={boot.heroes}
        roles={boot.roles}
        roundRole={roleName}
        playerName={nameOf(ids[picking])}
        selectedId={heroes[picking]?.id ?? null}
        onPick={onPick}
        onDismissed={() => {
          const side = reopenFor.current;
          reopenFor.current = null;
          if (side) setTimeout(() => openPicker(side), 250);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -space.sm },
  roleLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  plates: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  plate: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  plateWinner: { borderColor: colors.winnerEdge, backgroundColor: colors.surface },
  dimmed: { opacity: 0.55 },
  slot: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', gap: space.xs },
  slotEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.track, backgroundColor: colors.bg },
  slotLabel: { textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  killValue: { minWidth: 28, textAlign: 'center' },
  winnerBtn: {
    alignSelf: 'stretch',
    minHeight: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  nameButton: { minHeight: 32, justifyContent: 'center', alignSelf: 'stretch', alignItems: 'center' },
  winnerBtnOn: { borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  vs: { width: 44, alignItems: 'center', gap: space.xs },
  footer: { gap: space.sm },
  flex: { flex: 1 },
});
