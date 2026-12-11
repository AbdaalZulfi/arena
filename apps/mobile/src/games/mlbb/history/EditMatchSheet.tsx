import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { Minus, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Sheet } from '@/src/ui/Sheet';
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
  ref: RefObject<BottomSheetModal | null>;
  leagueId: number;
  boot: MlbbBootstrap;
  match: MlbbMatch | null;
  /** Open straight on the delete confirmation (from the swipe action). */
  confirmDelete: boolean;
}

const PORTRAIT = 56;

/**
 * Admin fix from History (PLAN.md 8.5), laid out like the History scoreboard row it opens from:
 * the round as one row of role icons, then both sides with the live score between them. Tap a
 * portrait to change the hero, tap a name to crown the winner (as on a narrow Face-off), steppers
 * under each side for kills. Save sends only what changed (PATCH). Delete sits in the header as an
 * icon and asks first; it is a soft delete, so the match number stays taken. The sheet fits its content.
 */
export function EditMatchSheet({ ref, leagueId, boot, match, confirmDelete }: Props) {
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

  const close = () => ref.current?.dismiss();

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
    if (Object.keys(changes).length === 0) return close();
    setBusy(true);
    setError(null);
    const { error: e } = await session.client.PATCH('/v1/mlbb/leagues/{leagueId}/matches/{matchId}', {
      params: { path: { leagueId, matchId: match.id } },
      body: changes,
    });
    setBusy(false);
    if (e) return setError((e as { error?: { message?: string } }).error?.message ?? "Couldn't save the changes.");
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
    if (!response.ok) return setError("Couldn't delete the match.");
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
    const name = nameOf(playerId);
    const hero = heroOf(n === 1 ? draft.character1Id : draft.character2Id);
    const heroRole = hero ? boot.roles.find((r) => r.name === hero.primaryRole) : undefined;
    const score = n === 1 ? draft.score1 : draft.score2;
    const setScore = (v: number) => setDraft({ ...draft, [n === 1 ? 'score1' : 'score2']: v });
    const won = draft.winnerId === playerId;
    return (
      <View style={styles.side}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hero ? `${name}'s hero: ${hero.name}. Change hero` : `Choose ${name}'s hero`}
          onPress={() => {
            setPicking(n);
            picker.current?.present();
          }}
          style={({ pressed }) => [styles.portrait, pressed && styles.pressed]}>
          {hero ? (
            <HeroTile
              name={hero.name}
              fill={roleFill(hero.primaryRole, heroRole?.color)}
              icon={heroRole?.icon}
              size={PORTRAIT}
              portraitId={hero.hasPortrait ? hero.id : null}
              round
            />
          ) : (
            <View style={styles.heroEmpty}>
              <Plus size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
            </View>
          )}
          <View style={styles.editBadge}>
            <Pencil size={11} strokeWidth={2.5} color={colors.text} />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: won }}
          accessibilityLabel={`${name} won`}
          hitSlop={6}
          onPress={() => setDraft({ ...draft, winnerId: playerId })}
          style={[styles.nameButton, won && styles.nameButtonOn]}>
          <Text style={styles.name} color={won ? colors.winner : colors.textMuted} numberOfLines={1}>
            {won ? `♛ ${name}` : name}
          </Text>
        </Pressable>
        <Text variant="small" muted numberOfLines={1}>
          {hero?.name ?? 'No hero'}
        </Text>
        <View style={styles.stepper}>
          <IconButton icon={Minus} label={`One kill less for ${name}`} disabled={score <= 0} onPress={() => setScore(score - 1)} />
          <Text variant="subheading" numeric style={styles.killValue}>
            {score}
          </Text>
          <IconButton icon={Plus} label={`One kill more for ${name}`} onPress={() => setScore(Math.min(Math.max(scoreMax, score), score + 1))} />
        </View>
      </View>
    );
  };

  const selectedRole = draft?.role ?? null;

  return (
    <>
      <Sheet
        ref={ref}
        title={match ? (confirming ? `Delete match ${match.matchNo}?` : `Match ${match.matchNo}`) : 'Match'}
        actions={
          match && !confirming ? (
            <IconButton icon={Trash2} label={`Delete match ${match.matchNo}`} onPress={() => setConfirming(true)} />
          ) : undefined
        }>
        {match && draft && !confirming && (
          <>
            <View style={styles.roundHead}>
              <Text variant="label" muted>
                Round
              </Text>
              <Text variant="label" style={styles.bold}>
                {selectedRole ?? 'Pick one'}
              </Text>
            </View>
            <View style={styles.roles} accessibilityRole="radiogroup">
              {boot.roles.map((r) => {
                const Icon = roleIcon(r.icon);
                const on = selectedRole === r.name;
                return (
                  <Pressable
                    key={r.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${r.name} round`}
                    onPress={() => setDraft({ ...draft, role: r.name })}
                    style={[styles.role, on && styles.roleOn]}>
                    <Icon size={iconSize.md} strokeWidth={iconStroke} color={on ? roleLine(roleFill(r.name, r.color)) : colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.board}>
              {side(1)}
              <View style={styles.centre} accessibilityLabel={`Score ${draft.score1} to ${draft.score2}`}>
                <Text numeric style={styles.score}>
                  <Text numeric style={styles.score} color={draft.winnerId === match.player1Id ? colors.winner : colors.text}>
                    {draft.score1}
                  </Text>
                  {' – '}
                  <Text numeric style={styles.score} color={draft.winnerId === match.player2Id ? colors.winner : colors.text}>
                    {draft.score2}
                  </Text>
                </Text>
              </View>
              {side(2)}
            </View>
            <Text variant="small" muted style={styles.hint}>
              Tap a name to pick the winner, a portrait to change the hero.
            </Text>
            {error && <Text color={colors.danger}>{error}</Text>}
            <Button title="Save changes" onPress={save} busy={busy} />
          </>
        )}

        {match && confirming && (
          <>
            <Text muted>It disappears from History and Stats. Its number stays taken, so later matches keep theirs.</Text>
            {error && <Text color={colors.danger}>{error}</Text>}
            <Button title="Delete match" kind="danger" onPress={remove} busy={busy} />
            <Button title="Keep it" kind="quiet" onPress={() => (confirmDelete ? close() : setConfirming(false))} />
          </>
        )}
      </Sheet>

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
  bold: { fontFamily: fonts.bold },
  pressed: { opacity: 0.75 },
  roundHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  roles: { flexDirection: 'row', gap: space.xs },
  role: {
    flex: 1,
    height: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  roleOn: { borderColor: colors.text, backgroundColor: colors.surfaceRaised },
  board: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  side: { flex: 1, alignItems: 'center', gap: 2 },
  portrait: { marginBottom: space.sm },
  heroEmpty: {
    width: PORTRAIT,
    height: PORTRAIT,
    borderRadius: PORTRAIT / 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  nameButton: {
    maxWidth: '100%',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  nameButtonOn: { borderColor: colors.winnerEdge, backgroundColor: colors.winnerTint },
  name: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  stepper: { flexDirection: 'row', alignItems: 'center', marginTop: space.sm },
  killValue: { minWidth: 24, textAlign: 'center' },
  centre: { width: 64, alignItems: 'center', paddingTop: PORTRAIT / 2 - 12 },
  score: { fontFamily: fonts.extraBold, fontSize: 20, lineHeight: 26 },
  hint: { textAlign: 'center' },
});
