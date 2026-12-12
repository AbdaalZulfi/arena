import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useUiScale } from '@/src/theme/scale';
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
  player1Id: number;
  player2Id: number;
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

/** When the match was saved, as History shows it; seeded matches have no real date. */
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
function playedLine(match: MlbbMatch): string {
  if (match.source === 'seed') return 'From the imported season';
  const d = new Date(match.createdAt);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86_400_000);
  const when = diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : dayFormat.format(d);
  return `${when}, ${timeFormat.format(d)}`;
}

/** Square portrait, as on Face-off: bigger now the steppers are gone, a little smaller in small windows. */
const PORTRAIT = 112;
const PORTRAIT_COMPACT = 92;

/**
 * Admin fix from History (PLAN.md 8.5), laid out like the History scoreboard row it opens from:
 * the round as one row of role icons, then both sides with the live score between them. Tap a
 * portrait for a kill and hold it to take one back (as on Face-off), the pencil on it to change the hero,
 * tap a name to crown the winner. Save sends only what changed (PATCH). Delete sits in the header as an
 * icon and asks first; it is a soft delete, so the match number stays taken. The sheet fits its content.
 */
export function EditMatchSheet({ ref, leagueId, boot, match, confirmDelete }: Props) {
  const queryClient = useQueryClient();
  const compact = useUiScale() < 0.9;
  const portrait = compact ? PORTRAIT_COMPACT : PORTRAIT;
  const { session } = useSession();
  const toast = useToast();
  const picker = useRef<BottomSheetModal>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picking, setPicking] = useState<Side>(1);
  const playerSheet = useRef<BottomSheetModal>(null);
  const deleteSheet = useRef<BottomSheetModal>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!match) return;
    setDraft({
      role: match.role ?? null,
      player1Id: match.player1Id,
      player2Id: match.player2Id,
      character1Id: match.character1Id ?? null,
      character2Id: match.character2Id ?? null,
      score1: match.score1,
      score2: match.score2,
      winnerId: match.winnerId,
    });
    if (confirmDelete) setTimeout(() => deleteSheet.current?.present(), 300);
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
    if (draft.player1Id !== match.player1Id) changes.player1Id = draft.player1Id;
    if (draft.player2Id !== match.player2Id) changes.player2Id = draft.player2Id;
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
    deleteSheet.current?.dismiss();
    close();
  };

  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const heroOf = (id: number | null) => boot.heroes.find((h) => h.id === id) ?? null;
  const scoreMax = boot.core.game.definition.score.max;

  const side = (n: Side) => {
    if (!match || !draft) return null;
    const playerId = n === 1 ? draft.player1Id : draft.player2Id;
    const name = nameOf(playerId);
    const hero = heroOf(n === 1 ? draft.character1Id : draft.character2Id);
    const heroRole = hero ? boot.roles.find((r) => r.name === hero.primaryRole) : undefined;
    const score = n === 1 ? draft.score1 : draft.score2;
    const setScore = (v: number) => setDraft({ ...draft, [n === 1 ? 'score1' : 'score2']: v });
    // Same as Face-off: tap the portrait for a kill, hold it to take one back.
    const addKill = (delta: 1 | -1) => {
      setScore(Math.max(0, Math.min(Math.max(scoreMax, score), score + delta)));
      if (delta > 0) Haptics.selectionAsync().catch(() => undefined);
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    };
    const changeHero = () => {
      setPicking(n);
      picker.current?.present();
    };
    const changePlayer = () => {
      setPicking(n);
      playerSheet.current?.present();
    };
    const won = draft.winnerId === playerId;
    const dimmed = !won;
    return (
      <View style={[styles.card, won && styles.cardWon, dimmed && styles.cardDimmed]}>
        <View style={styles.nameRow}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: won }}
            accessibilityLabel={`${name} won`}
            hitSlop={6}
            onPress={() => setDraft({ ...draft, winnerId: playerId })}
            style={styles.nameButton}>
            <Text variant="subheading" numberOfLines={1} color={won ? colors.winner : undefined}>
              {won ? `♛ ${name}` : name}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Change the player instead of ${name}`}
            hitSlop={8}
            onPress={changePlayer}
            style={({ pressed }) => [styles.miniButton, pressed && styles.pressed]}>
            <ChevronDown size={16} strokeWidth={2.25} color={colors.textMuted} />
          </Pressable>
        </View>
        <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hero ? `${name}: ${score} kills. Tap for one more, hold to take one back` : `Choose ${name}'s hero`}
          onPress={() => (hero ? addKill(1) : changeHero())}
          onLongPress={hero ? () => addKill(-1) : undefined}
          delayLongPress={350}
          style={({ pressed }) => [styles.slot, { width: portrait, height: portrait }, !hero && styles.slotEmpty, pressed && styles.tapped]}>
          {hero ? (
            <>
              <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, heroRole?.color)} icon={heroRole?.icon} size={portrait} portraitId={hero.hasPortrait ? hero.id : null} />
              <View style={styles.killBadge} pointerEvents="none">
                <Text numeric fixed style={styles.killBadgeText}>
                  {score}
                </Text>
              </View>
            </>
          ) : (
            <Plus size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
          )}
        </Pressable>
        {hero && (
          // The pencil sits on the portrait, beside it in the tree (no button inside a button): change the hero.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Change ${name}'s hero, ${hero.name}`}
            hitSlop={6}
            onPress={changeHero}
            style={({ pressed }) => [styles.pencil, pressed && styles.pressed]}>
            <Pencil size={14} strokeWidth={2.25} color={colors.onAccent} />
          </Pressable>
        )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hero ? `${name}'s hero: ${hero.name}. Change hero` : `Choose ${name}'s hero`}
          onPress={changeHero}
          hitSlop={6}
          style={({ pressed }) => [styles.heroRow, pressed && styles.pressed]}>
          <Text variant="label" numberOfLines={1} style={styles.heroName}>
            {hero?.name ?? 'Choose hero'}
          </Text>
          <Pencil size={12} strokeWidth={2} color={colors.textMuted} />
        </Pressable>
      </View>
    );
  };

  const selectedRole = draft?.role ?? null;

  return (
    <>
      <Sheet
        ref={ref}
        tallWhenSmall
        closable={false}
        title={match ? `Match ${match.matchNo}` : 'Match'}
        heading={
          match ? (
            <View>
              <Text variant="heading" numberOfLines={1}>
                Match {match.matchNo}
              </Text>
              <Text variant="label" muted numberOfLines={1}>
                {playedLine(match)}
              </Text>
            </View>
          ) : undefined
        }
        actions={
          match ? (
            <>
              <IconButton icon={Trash2} label={`Delete match ${match.matchNo}`} color={colors.danger} onPress={() => deleteSheet.current?.present()} />
              <IconButton icon={Check} label="Save changes" disabled={busy} onPress={save} />
            </>
          ) : undefined
        }>
        {match && draft && (
          <>

            <View style={styles.board}>
              {side(1)}
              <View style={styles.centre} accessibilityLabel={`Score ${draft.score1} to ${draft.score2}`}>
                <Text numeric style={styles.score}>
                  <Text numeric style={styles.score} color={draft.winnerId === draft.player1Id ? colors.winner : colors.text}>
                    {draft.score1}
                  </Text>
                  {' – '}
                  <Text numeric style={styles.score} color={draft.winnerId === draft.player2Id ? colors.winner : colors.text}>
                    {draft.score2}
                  </Text>
                </Text>
              </View>
              {side(2)}
            </View>
            <View style={styles.roundBlock}>
              <Text variant="label" muted>
                Round{selectedRole ? `: ${selectedRole}` : ''}
              </Text>
              <View style={styles.roundRow} accessibilityRole="radiogroup" accessibilityLabel="Round">
                {boot.roles
                  .filter((r) => r.active || r.name === selectedRole)
                  .map((r) => {
                    const Icon = roleIcon(r.icon);
                    const on = selectedRole === r.name;
                    const fill = roleFill(r.name, r.color);
                    return (
                      <Pressable
                        key={r.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${r.name} round`}
                        hitSlop={4}
                        onPress={() => setDraft({ ...draft, role: r.name })}
                        style={({ pressed }) => [styles.roundChip, on && { backgroundColor: fill, borderColor: fill }, pressed && styles.pressed]}>
                        <Icon size={iconSize.md} strokeWidth={on ? 2.25 : iconStroke} color={on ? '#FFFFFF' : roleLine(fill)} />
                      </Pressable>
                    );
                  })}
              </View>
            </View>
            {!compact && (
              <Text variant="small" muted style={styles.hint}>
                Tap a portrait per kill (hold to undo), a name to win. The pencil changes the hero, ▾ the player.
              </Text>
            )}
            {error && <Text color={colors.danger}>{error}</Text>}
          </>
        )}
      </Sheet>

      {match && (
        <Sheet
          ref={deleteSheet}
          title={`Delete match ${match.matchNo}?`}
          stack="push"
          closable={false}
          // Backing out (swipe down or tap outside) also leaves the edit sheet when it was opened only to delete.
          onDismiss={() => {
            if (confirmDelete) close();
          }}
          heading={
            <View>
              <Text variant="heading" numberOfLines={1}>
                Delete match {match.matchNo}?
              </Text>
              <Text variant="label" muted numberOfLines={1}>
                It leaves History and Stats. Its number stays taken.
              </Text>
            </View>
          }>
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title="Delete match" kind="danger" onPress={remove} busy={busy} />
        </Sheet>
      )}

      {match && draft && (
        <Sheet ref={playerSheet} title={picking === 1 ? 'Left player' : 'Right player'} stack="push">
          <View style={styles.roleList} accessibilityRole="radiogroup">
            {[...boot.core.members]
              .sort((a, b) => Number(b.active) - Number(a.active) || a.sortOrder - b.sortOrder)
              .map((m, i) => {
                const mine = picking === 1 ? draft.player1Id : draft.player2Id;
                const other = picking === 1 ? draft.player2Id : draft.player1Id;
                const on = m.userId === mine;
                const taken = m.userId === other;
                return (
                  <Pressable
                    key={m.userId}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: taken }}
                    accessibilityLabel={taken ? `${m.name}, already the other player` : m.name}
                    disabled={taken}
                    onPress={() => {
                      const key = picking === 1 ? 'player1Id' : 'player2Id';
                      // The winner follows the swap: if the player being replaced had won, the new one has.
                      setDraft({ ...draft, [key]: m.userId, winnerId: draft.winnerId === mine ? m.userId : draft.winnerId });
                      playerSheet.current?.dismiss();
                    }}
                    style={({ pressed }) => [styles.roleItem, i > 0 && styles.roleDivider, pressed && styles.pressed, taken && styles.dim]}>
                    <Text style={[styles.flex, on && styles.bold]}>
                      {m.name}
                      {!m.active ? <Text muted> (removed)</Text> : null}
                    </Text>
                    {taken ? (
                      <Text variant="small" muted>
                        Other side
                      </Text>
                    ) : on ? (
                      <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />
                    ) : null}
                  </Pressable>
                );
              })}
          </View>
        </Sheet>
      )}

      {match && draft && (
        <HeroPickerSheet
          ref={picker}
          heroes={boot.heroes}
          roles={boot.roles}
          roundRole={draft.role ?? boot.roles[0]?.name ?? ''}
          playerName={nameOf(picking === 1 ? draft.player1Id : draft.player2Id)}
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
  flex: { flex: 1 },
  roleList: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  roleItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  roleDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  tapped: { transform: [{ scale: 0.96 }] },
  card: {
    flex: 1,
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    backgroundColor: colors.bg,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardWon: { borderColor: colors.winnerEdge },
  cardDimmed: { opacity: 0.6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', justifyContent: 'center', gap: 2 },
  nameButton: { minHeight: 32, justifyContent: 'center', alignItems: 'center', flexShrink: 1 },
  miniButton: { width: 28, height: 28, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  pencil: {
    position: 'absolute',
    left: -6,
    bottom: -6,
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, maxWidth: '100%' },
  heroName: { color: colors.textMuted, flexShrink: 1 },
  dim: { opacity: 0.45 },
  slot: { borderRadius: radius.control, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slotEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.track, backgroundColor: colors.surface },
  // The count along the top of the portrait, as on Face-off.
  killBadge: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', paddingVertical: 2, backgroundColor: colors.overlay },
  killBadgeText: { fontFamily: fonts.extraBold, fontSize: 22, lineHeight: 28, color: colors.onOverlay },
  centre: { width: 52, alignItems: 'center' },
  score: { fontFamily: fonts.extraBold, fontSize: 20, lineHeight: 26 },
  hint: { textAlign: 'center' },
  roundBlock: { gap: space.sm, alignItems: 'center' },
  roundRow: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, flexWrap: 'wrap' },
  roundChip: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
