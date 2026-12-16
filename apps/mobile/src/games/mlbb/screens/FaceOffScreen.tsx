import { formatWinPct, headToHead, playerLine, type StatsMatch } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronLeft, Dices, Play, Plus, Save } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { seriesLabel, useTournaments } from '@/src/core/tournaments/api';
import { useFaceOffHeroes } from '@/src/games/mlbb/tournaments/api';
import { PickScreen } from '@/src/games/mlbb/tournaments/PickScreen';
import { SmokeReveal } from '@/src/games/mlbb/tournaments/SmokeReveal';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { addMatchToCache, newKey, removeMatchFromCache, saveQueue, sendMatch } from '@/src/games/mlbb/saves';
import type { FaceOffProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { useUiScale } from '@/src/theme/scale';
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
  const uiScale = useUiScale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { session } = useSession();
  const picker = useRef<BottomSheetModal>(null);
  const key = useRef<string>(newKey()); // one Idempotency-Key per match: retries never duplicate
  const [heroes, setHeroes] = useState<Record<Side, Hero | null>>({ left: null, right: null });
  const [kills, setKills] = useState<Record<Side, number>>({ left: 0, right: 0 });
  const [winner, setWinner] = useState<Side | null>(null);
  // Heroes are locked with Start (every screen size); then a tap on a hero's card counts a kill.
  const [started, setStarted] = useState<boolean>(false);
  const [picking, setPicking] = useState<Side>('left');
  const reopenFor = useRef<Side | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // A tournament match (PLAN.md 3.9): each side picks from their own hand; locked heroes come filled in.
  const tournamentHeroes = useFaceOffHeroes(leagueId, seriesId);
  const tournaments = useTournaments(seriesId !== null ? leagueId : null);
  const tournament = seriesId !== null ? tournaments.data?.find((t) => t.series.some((x) => x.id === seriesId)) : undefined;
  const series = tournament?.series.find((x) => x.id === seriesId);
  const tournamentLabel = tournament && series ? `${tournament.title} · ${seriesLabel(tournament, series)}` : null;
  // A tournament match (user decision 2026-12-14): both pick blind first (PickScreen); once both have,
  // the smoke clears on the two heroes and the match screen opens with them filled in.
  const revealed = tournamentHeroes.data?.hero1 != null && tournamentHeroes.data?.hero2 != null;
  const [intro, setIntro] = useState<boolean>(true);
  const revealedHeroes = useMemo(() => {
    const d = tournamentHeroes.data;
    if (!d || d.hero1 == null || d.hero2 == null) return null;
    const byPlayer = (pid: number) => boot.heroes.find((h) => h.id === (pid === d.player1Id ? d.hero1 : d.hero2));
    const l = byPlayer(leftId);
    const r = byPlayer(rightId);
    return l && r ? { left: l, right: r } : null;
  }, [tournamentHeroes.data, boot.heroes, leftId, rightId]);
  const endIntro = useCallback(() => setIntro(false), []);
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
  const RoleIcon = roleIcon(role?.icon);
  const roleFillColor = roleFill(roleName, role?.color);
  const roleColor = roleLine(roleFillColor);
  const ready = !!heroes.left && !!heroes.right && !!winner;

  // Plates share the width with the "vs" column.
  const plateWidth = Math.floor((width - space.edge * 2 - 44 - space.sm * 2) / 2);
  // One way everywhere (user decision 2026-12-12): pick heroes, Start, tap a card for a kill (hold to
  // take one back), tap a name to crown the winner, save from the middle. Small windows (narrow plates,
  // or a short pop-up / split screen) only drop the record line and shrink the portrait.
  const compact = plateWidth < 130 || uiScale < 0.9;
  // The portrait also shrinks with a short window, so the plates never climb over the header.
  const slot = Math.max(64, Math.min(128, plateWidth - space.lg * 2, height - insets.top - insets.bottom - 200));
  const addKill = (side: Side, delta: 1 | -1) => {
    setKills((k) => ({ ...k, [side]: Math.max(0, Math.min(scoreMax, k[side] + delta)) }));
    if (delta > 0) Haptics.selectionAsync().catch(() => undefined);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  const openPicker = (side: Side) => {
    if (seriesId !== null) return; // a tournament match plays the dealt heroes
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
      ...(seriesId !== null ? { seriesId } : {}),
    };
    const { outcome, match } = await sendMatch(session, leagueId, body, key.current);
    setSaving(false);
    const winnerName = nameOf(ids[winner]);

    if (outcome.kind === 'saved' && match) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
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

  if (seriesId !== null && !revealed && tournamentHeroes.data) {
    const d = tournamentHeroes.data;
    return (
      <PickScreen
        leagueId={leagueId}
        boot={boot}
        seriesId={seriesId}
        roleName={roleName}
        label={tournamentLabel}
        player1Id={d.player1Id}
        player2Id={d.player2Id}
        picked1={d.picked1}
        picked2={d.picked2}
        onBack={leave}
      />
    );
  }
  if (seriesId !== null && !revealed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.top}>
          <IconButton icon={ChevronLeft} label="Back" onPress={leave} />
        </View>
        <StateView
          loading={tournamentHeroes.isPending}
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
      <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
        <Polygon points={`0,0 ${width * 0.64},0 ${width * 0.22},${height} 0,${height}`} fill={roleFillColor} fillOpacity={0.16} />
      </Svg>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back to the draw" onPress={leave} />
        <View style={styles.flex}>
          <View style={styles.titleRow} accessible accessibilityLabel={`Match ${nextNo}, ${roleName} round`}>
            <Text variant="heading" numberOfLines={1} style={styles.noShrink}>
              Match {nextNo}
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
            onPress={() => (started ? void save() : setStarted(true))}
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
        <View style={styles.poster} accessible accessibilityLabel={tournament && series ? `${tournament.title}, ${seriesLabel(tournament, series)}, ${roleName}` : `${roleName} round`}>
          <View style={[styles.badgeRing, { backgroundColor: roleFillColor + '40' }]}>
            <View style={[styles.badge, { backgroundColor: roleFillColor }]}>
              <RoleIcon size={26} strokeWidth={2.25} color="#FFFFFF" />
            </View>
          </View>
          <Text fixed style={styles.posterTitle} numberOfLines={2}>
            {tournament ? tournament.title : `${roleName} round`}
          </Text>
          {tournament && series && (
            <Text variant="small" muted numberOfLines={1}>
              {`${seriesLabel(tournament, series)} · ${roleName}`}
            </Text>
          )}
        </View>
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
          onPress={() => (started ? void save() : setStarted(true))}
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
      {/* The smoke: both picked heroes for a tournament match; the two players for one off the wheel. */}
      {intro && (seriesId !== null ? revealedHeroes : true) && (
        <SmokeReveal boot={boot} left={revealedHeroes?.left} right={revealedHeroes?.right} leftName={nameOf(leftId)} rightName={nameOf(rightId)}
          leftId={leftId} rightId={rightId} leagueId={leagueId} roleName={roleName} onDone={endIntro} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.edge },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  noShrink: { flexShrink: 0 },
  headerAction: { width: space.touch, height: space.touch, borderRadius: space.touch / 2, alignItems: 'center', justifyContent: 'center' },
  headerActionOn: { backgroundColor: colors.accent },
  headerActionOff: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  arena: { flex: 1, justifyContent: 'center', gap: space.section * 1.5 },
  poster: { alignItems: 'center', gap: space.xs },
  badgeRing: { padding: 6, borderRadius: 40, marginBottom: space.sm },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  posterTitle: { fontFamily: fonts.display, fontSize: 40, lineHeight: 40, color: colors.text, letterSpacing: 0.5, textAlign: 'center' },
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
