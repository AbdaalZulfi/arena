import { formatWinPct, headToHead, playerLine, type StatsMatch } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter } from 'expo-router';
import { ChevronLeft, Dices, Play, Plus, Save } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { seriesLabel, useTournaments } from '@/src/core/tournaments/api';
import { useFaceOffHeroes } from '@/src/games/mlbb/tournaments/api';
import { MatchPoster, RoleSlice, useMatchLayout } from '@/src/games/mlbb/screens/MatchPoster';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useAnnounceMatch } from '@/src/games/mlbb/live';
import { addMatchToCache, newKey, removeMatchFromCache, saveQueue, sendMatch } from '@/src/games/mlbb/saves';
import type { FaceOffProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill } from '@/src/ui/roleIcons';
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
  const seriesId = params.series ? Number(params.series) : null;
  return <FaceOff leagueId={leagueId} boot={boot.data} roleName={params.role} leftId={left.userId} rightId={right.userId} seriesId={seriesId} />;
}

interface FaceOffInnerProps {
  leagueId: number;
  boot: MlbbBootstrap;
  roleName: string;
  leftId: number;
  rightId: number;
  /** A tournament series this match plays (PLAN.md 3.9), from the tournament page or Events. */
  seriesId: number | null;
}

function FaceOff({ leagueId, boot, roleName, leftId, rightId, seriesId }: FaceOffInnerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { session, me } = useSession();
  const picker = useRef<BottomSheetModal>(null);
  const key = useRef<string>(newKey()); // one Idempotency-Key per match: retries never duplicate
  // Back into a match this person started (Playing now on Play, or the page reloaded): it's still on.
  const [resumed] = useState(() => {
    const on = (boot.live ?? []).find((m) => m.startedById === me?.id && m.role === roleName && (m.seriesId ?? null) === seriesId);
    if (!on) return null;
    const heroOf = (id: number) => boot.heroes.find((h) => h.id === id) ?? null;
    if (on.player1Id === leftId && on.player2Id === rightId) return { left: heroOf(on.character1Id), right: heroOf(on.character2Id) };
    if (on.player1Id === rightId && on.player2Id === leftId) return { left: heroOf(on.character2Id), right: heroOf(on.character1Id) };
    return null;
  });
  const announce = useAnnounceMatch(leagueId, resumed !== null);
  const [heroes, setHeroes] = useState<Record<Side, Hero | null>>(resumed ?? { left: null, right: null });
  const [kills, setKills] = useState<Record<Side, number>>({ left: 0, right: 0 });
  const [winner, setWinner] = useState<Side | null>(null);
  // Heroes are locked with Start (every screen size); then a tap on a hero's card counts a kill.
  const [started, setStarted] = useState<boolean>(resumed !== null);
  const [picking, setPicking] = useState<Side>('left');
  const reopenFor = useRef<Side | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // A tournament match (PLAN.md 3.9): each side picks from their own hand; locked heroes come filled in.
  const tournamentHeroes = useFaceOffHeroes(leagueId, seriesId);
  const tournaments = useTournaments(seriesId !== null ? leagueId : null);
  const tournament = seriesId !== null ? tournaments.data?.find((t) => t.series.some((x) => x.id === seriesId)) : undefined;
  const series = tournament?.series.find((x) => x.id === seriesId);
  // Picked blind on the tournament's page; this screen opens only once both are in (2026-12-16).
  const revealed = tournamentHeroes.data?.hero1 != null && tournamentHeroes.data?.hero2 != null;
  useEffect(() => {
    const d = tournamentHeroes.data;
    if (!d || d.hero1 == null || d.hero2 == null) return;
    const byPlayer = (pid: number) => boot.heroes.find((h) => h.id === (pid === d.player1Id ? d.hero1 : d.hero2)) ?? null;
    setHeroes((h) => (h.left || h.right ? h : { left: byPlayer(leftId), right: byPlayer(rightId) }));
  }, [tournamentHeroes.data, boot.heroes, leftId, rightId]);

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
  const roleFillColor = roleFill(roleName, role?.color);
  const posterStage = tournament && series ? `${seriesLabel(tournament, series)} · ${roleName}` : null;
  const ready = !!heroes.left && !!heroes.right && !!winner;

  // One way everywhere (user decision 2026-12-12): pick heroes, Start, tap a card for a kill (hold to
  // take one back), tap a name to crown the winner, save from the middle. Small windows (narrow plates,
  // or a short pop-up / split screen) only drop the record line and shrink the portrait.
  const { plateWidth, compact } = useMatchLayout();
  // The portrait also shrinks with a short window, so the plates never climb over the header.
  const slot = Math.max(64, Math.min(128, plateWidth - space.lg * 2, height - insets.top - insets.bottom - 200));
  const addKill = (side: Side, delta: 1 | -1) => {
    setKills((k) => ({ ...k, [side]: Math.max(0, Math.min(scoreMax, k[side] + delta)) }));
    if (delta > 0) Haptics.selectionAsync().catch(() => undefined);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  /** Start, or a hero changed after it: everyone's Play tab shows this match. */
  const goLive = (h: Record<Side, Hero | null>) => {
    if (!h.left || !h.right) return;
    announce.start({ role: roleName, player1Id: leftId, character1Id: h.left.id, player2Id: rightId, character2Id: h.right.id, seriesId });
  };
  const start = () => {
    setStarted(true);
    goLive(heroes);
  };

  const openPicker = (side: Side) => {
    if (seriesId !== null) return; // a tournament match plays the dealt heroes
    setPicking(side);
    picker.current?.present();
  };

  const onPick = (hero: Hero) => {
    const next = { ...heroes, [picking]: hero };
    setHeroes(next);
    if (started) goLive(next);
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
      ...(seriesId !== null ? { seriesId } : {}),
    };
    const { outcome, match } = await sendMatch(session, leagueId, body, key.current);
    setSaving(false);
    const winnerName = nameOf(ids[winner]);

    if (outcome.kind === 'saved' && match) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      announce.saved();
      addMatchToCache(queryClient, leagueId, match);
      queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
      if (seriesId !== null) queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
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

  // One short line under the title (user decision: concise, never two lines).
  const status = seriesId !== null && tournamentHeroes.isError
    ? (tournamentHeroes.error as Error).message
    : !heroes.left || !heroes.right
    ? 'Pick both heroes.'
    : !started
      ? compact
        ? 'Tap ▶ to start.'
        : 'Tap Start when ready.'
      : !winner
        ? 'Tap a hero per kill, a name to win.'
        : 'Ready to save.';

  // Opened too early (an old link): picking is done on the tournament's page.
  if (seriesId !== null && !revealed && tournamentHeroes.data && tournament) return <Redirect href={`/tournaments/${tournament.id}`} />;
  if (seriesId !== null && !revealed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.top}>
          <IconButton icon={ChevronLeft} label="Back" onPress={leave} />
        </View>
        <StateView
          loading={!tournamentHeroes.isError}
          title={tournamentHeroes.isError ? "Couldn't load the heroes" : undefined}
          message={tournamentHeroes.isError ? (tournamentHeroes.error as Error).message : undefined}
          action={tournamentHeroes.isError ? { label: 'Try again', onPress: () => void tournamentHeroes.refetch() } : undefined}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
      {/* The round's role colour on the diagonal, as on the Rounds cards (user decision 2026-12-14). */}
      <RoleSlice fill={roleFillColor} width={width} height={height} />
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back to the draw" onPress={leave} />
        <View style={styles.flex}>
          <View style={styles.titleRow} accessible accessibilityLabel={tournament ? `${tournament.title}, Match ${nextNo}, ${roleName} round` : `${roleName} round`}>
            <Text variant="heading" numberOfLines={1} style={styles.shrink}>
              {tournament ? (compact ? tournament.title : `Match ${nextNo}`) : `${roleName} round`}
            </Text>
          </View>
          {/* The next step, changing as you go (errors in red). */}
          <Text
            variant="label"
            numberOfLines={1}
            muted={!error}
            color={error ? colors.danger : undefined}
            accessibilityLiveRegion="polite">
            {error ?? status}
          </Text>
        </View>
        {/* Small windows: the action is a round button up here. Bigger screens: a full-width one at the bottom. */}
        {compact && heroes.left && heroes.right ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={started ? 'Save match' : 'Start: lock in both heroes'}
            accessibilityState={{ disabled: started && (!ready || saving) }}
            disabled={started && (!ready || saving)}
            onPress={() => (started ? void save() : start())}
            style={({ pressed }) => [
              styles.headerAction,
              !started || (ready && !saving) ? styles.headerActionOn : styles.headerActionOff,
              pressed && styles.pressed,
            ]}>
            {started ? (
              <Save size={iconSize.md} strokeWidth={iconStroke} color={ready && !saving ? colors.onAccent : colors.textMuted} />
            ) : (
              <Play size={iconSize.md} strokeWidth={iconStroke} color={colors.onAccent} />
            )}
          </Pressable>
        ) : (
          <View style={styles.headerAction} />
        )}
      </View>

      <View style={styles.arena}>
      {/* The match as a poster: the role, and the tournament when it's one (user decision 2026-12-14). */}
      {!compact && (
        <MatchPoster role={roleName} look={role} matchNo={nextNo} title={tournament?.title} stage={posterStage} />
      )}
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
              {!compact && (
                <Text variant="small" muted numeric numberOfLines={1}>
                  {line.wins}W {line.losses}L · {formatWinPct(line.wins, line.played)}
                </Text>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  started
                    ? `${nameOf(id)}: ${kills[side]} kills. Tap for one more, hold to take one back`
                    : hero
                      ? `${nameOf(id)}'s hero: ${hero.name}. Change hero`
                      : `Choose ${nameOf(id)}'s hero`
                }
                onPress={() => (started ? addKill(side, 1) : openPicker(side))}
                onLongPress={started ? () => addKill(side, -1) : undefined}
                delayLongPress={350}
                style={({ pressed }) => [styles.slot, { width: slot, height: slot }, !hero && styles.slotEmpty, pressed && started && styles.slotPressed]}>
                {hero ? (
                  <>
                    <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, heroStyle?.color)} icon={heroStyle?.icon} size={slot} portraitId={hero.hasPortrait ? hero.id : null} />
                    {started && (
                      <View style={styles.killBadge} pointerEvents="none">
                        <Text numeric style={styles.killBadgeText} fixed>
                          {kills[side]}
                        </Text>
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    <Plus size={iconSize.lg} strokeWidth={iconStroke} color={colors.textMuted} />
                    <Text variant={slot < 96 ? "small" : "label"} muted numberOfLines={1} style={styles.slotLabel}>
                      {slot < 96 ? "Hero" : "Choose hero"}
                    </Text>
                  </>
                )}
              </Pressable>
              {started && hero ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${nameOf(id)}'s hero: ${hero.name}. Change hero`} onPress={() => openPicker(side)} hitSlop={6}>
                  <Text variant="label" numberOfLines={1} style={styles.heroLink}>
                    {hero.name}
                  </Text>
                </Pressable>
              ) : (
                <Text variant="label" numberOfLines={1} muted={!hero}>
                  {hero?.name ?? '\u00A0'}
                </Text>
              )}


            </View>
          );
          return i === 0 ? (
            [
              plate,
              <View key="vs" style={styles.vs}>
                <Text fixed style={styles.vsText} accessibilityLabel="versus">
                  VS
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
      </View>


      {!compact && (
        <Button
          title={started ? 'Save match' : 'Start'}
          onPress={() => (started ? void save() : start())}
          disabled={started ? !ready : !heroes.left || !heroes.right}
          busy={saving}
        />
      )}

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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headerAction: { width: space.touch, height: space.touch, borderRadius: space.touch / 2, alignItems: 'center', justifyContent: 'center' },
  headerActionOn: { backgroundColor: colors.accent },
  headerActionOff: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  arena: { flex: 1, justifyContent: 'center', gap: space.section * 1.5 },
  plates: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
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
  nameButton: { minHeight: 32, justifyContent: 'center', alignSelf: 'stretch', alignItems: 'center' },
  vs: { width: 44, alignItems: 'center', gap: space.xs },
  // Bebas Neue, the launch wordmark's face (user decision 2026-12-12), as on History's edit sheet.
  vsText: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 3, color: colors.textMuted },
  pressed: { opacity: 0.75 },
  slotPressed: { transform: [{ scale: 0.96 }] },
  // The count sits along the top of the portrait, clear of the hero's role icon in the corner.
  killBadge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    alignItems: 'center',
    paddingVertical: 2,
    backgroundColor: colors.overlay,
  },
  killBadgeText: { fontFamily: fonts.extraBold, fontSize: 24, lineHeight: 30, color: colors.onOverlay },
  heroLink: { textDecorationLine: 'underline', color: colors.textMuted },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
});
