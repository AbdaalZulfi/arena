import { drawSpin, headToHead, unorderedPairs } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { Dices, RotateCcw, SlidersHorizontal, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import { useFlushPendingSaves } from '@/src/games/mlbb/saves';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { PlayTournamentCard } from '@/src/games/mlbb/tournaments/PlayTournamentCard';
import { PlayingNow } from '@/src/games/mlbb/live';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { SmokePreload } from '@/src/games/mlbb/tournaments/SmokeReveal';
import { PlayerFace } from '@/src/games/mlbb/stats/PlayerFace';
import { SpinSetupSheet } from '@/src/games/mlbb/wheel/SpinSetupSheet';
import { TonightPanel } from '@/src/games/mlbb/wheel/TonightPanel';
import { useTonight, type TonightChange } from '@/src/games/mlbb/wheel/useTonight';
import { Wheel, type WheelHandle } from '@/src/games/mlbb/wheel/Wheel';
import type { ModuleScreenProps } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { useUiScale } from '@/src/theme/scale';
import { colors, iconSize, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';

type Role = MlbbBootstrap['roles'][number];
type Member = MlbbBootstrap['core']['members'][number];

interface Result {
  role: Role;
  left: Member;
  right: Member;
}

/** The tonight column beside the wheel on desktops (the approved prototype). */
const PANEL_WIDTH = 336;

/**
 * MLBB Play (PLAN.md 8.1): the season line, the wheel (tap it, or the Spin button on normal screens); after a spin, the
 * drawn role and pair with Face-off. Must fit one phone screen without scrolling.
 */
export function PlayScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView title="Couldn't load the league" message="Check your connection." action={{ label: 'Try again', onPress: () => void boot.refetch() }} />;
  return <Play leagueId={leagueId} boot={boot.data} />;
}

function Play({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const router = useRouter();
  const { me } = useSession();
  const { width, height } = useWindowDimensions();
  const { wide, desktop, gutter } = useLayout();
  // Tablets and desktops (PLAN.md 8): spin setup sits beside the wheel on desktops (and landscape
  // tablet windows), under it on portrait tablets.
  const beside = desktop || (wide && width > height);
  const wheel = useRef<WheelHandle>(null);
  const setup = useRef<BottomSheetModal>(null);
  const focused = useRef<boolean>(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  const scale = useUiScale();
  // Small windows give the Spin button's room to the wheel; you tap the wheel instead.
  const compact = scale < 0.9;
  const { tonight, save } = useTonight(leagueId);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [area, setArea] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const queryClient = useQueryClient();
  useFlushPendingSaves(queryClient);

  // A match was saved (or undone): back to a fresh draw.
  const matchCount = boot.matches.length;
  useEffect(() => {
    setPhase('idle');
    setResult(null);
  }, [matchCount]);

  const activeMembers = useMemo(() => boot.core.members.filter((m) => m.active), [boot]);
  const activeRoles = useMemo(() => boot.roles.filter((r) => r.active), [boot]);
  const players = activeMembers.filter((m) => !tonight.offPlayers.includes(m.userId));
  const roles = activeRoles.filter((r) => !tonight.offRoles.includes(r.id));
  const pairs = useMemo(() => unorderedPairs(players), [players]);
  const canSpin = roles.length > 0 && pairs.length > 0;
  // Faces only where they show: the tonight panel and the wheel's disc on big screens.
  const faces = useMemo(() => {
    if (!wide) return null;
    const matches = asStats(boot.matches);
    return new Map(activeMembers.map((m) => [m.userId, faceOf(boot, matches, m.userId)]));
  }, [wide, boot, activeMembers]);

  // PLAN.md 8.1: the wheel takes whatever height is left. The pointer sits 10 px above it, so leave
  // room for that too; it never grows past the space (it used to, and the header clipped its top).
  // Big screens (PLAN.md 8): as big as its column allows, up to 600 under the wheel's own controls.
  const size = wide
    ? Math.round(Math.max(96, Math.min(beside ? 760 : 600, area.width, area.height - 18)))
    : Math.round(Math.max(96, Math.min(520, width - space.sm * 2, area.height - 18)));

  const spin = () => {
    if (!canSpin || phase === 'spinning') return;
    const met = (a: Member, b: Member) => headToHead(asStats(boot.matches), a.userId, b.userId).played;
    const draw = drawSpin(roles, players, Math.random, tonight.fair ? met : undefined);
    setPhase('spinning');
    setResult(null);
    wheel.current?.spinTo(draw.roleIndex, draw.pairIndex, () => {
      const landed = { role: draw.role, left: draw.pair.left, right: draw.pair.right };
      setResult(landed);
      setPhase('done');
      // Straight into Face-off (user decision 2026-12-14): a beat to see where it landed, then the
      // smoke starts over the wheel and clears on the match. Back returns here to spin again. Guests stay
      // (Face-off needs a sign-in), and so does anyone who left this tab while it was spinning.
      setTimeout(() => {
        if (me && focused.current) goFaceOff(landed);
      }, 300);
    });
  };

  const openMatch = useOpenMatch(MatchReveal);
  const goFaceOff = (draw: { role: { name: string }; left: { userId: number }; right: { userId: number } }) =>
    openMatch({ leagueId, role: draw.role.name, left: draw.left.userId, right: draw.right.userId }, true);

  const faceOff = () => {
    if (!result) return;
    if (!me) {
      router.push('/sign-in');
      return;
    }
    goFaceOff(result);
  };

  // A new tonight (Done in the sheet, or any change in the panel) starts a fresh draw.
  const changeTonight = (change: TonightChange) => {
    save(change);
    setPhase('idle');
    setResult(null);
  };

  const ResultIcon = result ? roleIcon(result.role.icon) : Dices;
  // The header's subtitle is the next step (the standings live in Stats); spin setup sits beside it.
  const step = !canSpin
    ? 'Set up the wheel first'
    : phase === 'spinning'
      ? 'Spinning…'
      : phase === 'done'
        ? 'Tap for Face-off, hold to spin again'
        : compact
          ? 'Tap the wheel to spin'
          : 'Tap the wheel or Spin';
  useHeaderSlot(
    {
      subtitle: step,
      // Big screens show spin setup on the page, so the header has no button for it.
      actions: wide ? undefined : (
        <IconButton icon={SlidersHorizontal} label="Spin setup" onPress={() => setup.current?.present()} disabled={phase === 'spinning'} />
      ),
    },
    [step, phase, wide],
  );
  const resultColor = result ? roleLine(roleFill(result.role.name, result.role.color)) : colors.text;

  const wheelView = area.height > 0 && canSpin && (
    <Wheel
      ref={wheel}
      size={size}
      roles={roles.map((r) => ({ name: r.name, fill: roleFill(r.name, r.color), icon: r.icon }))}
      pairs={pairs.map(([a, b]) => [a.name, b.name])}
      hubIcon={ResultIcon}
      hubIconColor={resultColor}
      hubLabel={phase === 'done' && result ? `Go to face-off: ${result.role.name} round, ${result.left.name} vs ${result.right.name}` : 'Spin the wheel'}
      onHubPress={phase === 'done' ? faceOff : spin}
      onHubLongPress={spin}
      hubDisabled={phase === 'spinning'}
      roomy={wide}
      renderFace={
        faces
          ? (pair, side, px) => {
              const m = pairs[pair]?.[side];
              return m ? <PlayerFace name={m.name} hero={faces.get(m.userId) ?? null} roles={boot.roles} size={px} /> : null;
            }
          : undefined
      }
    />
  );
  // On big screens the setup is on the page, so the empty state only says what to do.
  const emptyView =
    !canSpin &&
    (activeMembers.length < 2 ? (
      <EmptyState
        icon={Users}
        title="Add two players"
        body={me?.role === 'ADMIN' ? 'The wheel needs two players.' : 'The admin adds them in Settings.'}
        action={me?.role === 'ADMIN' ? { label: 'Add players', onPress: () => router.navigate('/settings') } : undefined}
      />
    ) : (
      <EmptyState
        icon={SlidersHorizontal}
        title={players.length < 2 ? "Pick who's playing" : 'Pick a role'}
        body={players.length < 2 ? 'Turn on two players.' : 'Turn on a role.'}
        action={wide ? undefined : { label: 'Open spin setup', onPress: () => setup.current?.present() }}
      />
    ));
  const spinAgain = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Spin again"
      onPress={spin}
      disabled={!canSpin}
      style={({ pressed }) => [styles.spinAgain, pressed && styles.pressedButton]}>
      <RotateCcw size={iconSize.md} strokeWidth={2.25} color={colors.text} />
    </Pressable>
  );
  const setupSheet = (
    <SpinSetupSheet
      ref={setup}
      players={activeMembers.map((m) => ({ id: m.userId, name: m.name }))}
      roles={activeRoles}
      tonight={tonight}
      onDone={changeTonight}
    />
  );

  if (wide) {
    const measure = (e: { nativeEvent: { layout: { width: number; height: number } } }) =>
      setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
    const stage = (
      <View style={[styles.stage, { padding: gutter }, !beside && styles.stageStacked]}>
        <View style={styles.area} onLayout={measure}>
          {wheelView}
          {emptyView}
        </View>
        {/* After a spin: spin again as a round icon, Face-off forward (user decision 2026-12-12). */}
        <View style={styles.wideActions}>
          {phase === 'done' && result ? (
            <>
              {spinAgain}
              <View style={styles.wideButton}>
                <Button title="Face-off" onPress={faceOff} />
              </View>
            </>
          ) : (
            <View style={styles.wideButton}>
              <Button title="Spin" onPress={spin} disabled={!canSpin} busy={phase === 'spinning'} />
            </View>
          )}
        </View>
      </View>
    );
    const panel = (
      <TonightPanel
        players={activeMembers.map((m) => ({ id: m.userId, name: m.name, hero: faces?.get(m.userId) ?? null }))}
        roles={activeRoles}
        allRoles={boot.roles}
        tonight={tonight}
        onChange={changeTonight}
        disabled={phase === 'spinning'}
        split={!beside}
      />
    );
    return beside ? (
      <View style={styles.wideRoot}>
        {stage}
        <ScrollView style={styles.aside} contentContainerStyle={[styles.asideBody, { padding: gutter - space.xs }]}>
          {/* The live cards head the column, so the wheel keeps the middle. */}
          <PlayingNow leagueId={leagueId} boot={boot} />
          <PlayTournamentCard leagueId={leagueId} boot={boot} />
          {panel}
        </ScrollView>
        <SmokePreload />
      </View>
    ) : (
      <ScrollView style={styles.flex} contentContainerStyle={styles.stackBody}>
        <View style={{ paddingHorizontal: gutter }}>
          <PlayingNow leagueId={leagueId} boot={boot} />
          <PlayTournamentCard leagueId={leagueId} boot={boot} />
        </View>
        {stage}
        <View style={[styles.below, { paddingHorizontal: gutter + space.xs }]}>{panel}</View>
        <SmokePreload />
      </ScrollView>
    );
  }

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>
      <PlayingNow leagueId={leagueId} boot={boot} />
      <PlayTournamentCard leagueId={leagueId} boot={boot} />
      <SmokePreload />

      <View style={styles.area} onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {wheelView}
        {emptyView}
      </View>

      {!compact &&
        (phase === 'done' && result ? (
          // After a spin (user decision 2026-12-12): spin again is a round icon, Face-off goes forward.
          <View style={styles.bottomRow}>
            {spinAgain}
            <View style={styles.flex}>
              <Button title="Face-off" onPress={faceOff} />
            </View>
          </View>
        ) : (
          <Button title="Spin" onPress={spin} disabled={!canSpin} busy={phase === 'spinning'} />
        ))}

      {setupSheet}
    </View>
  );
}

const styles = StyleSheet.create({
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  spinAgain: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  pressedButton: { opacity: 0.75 },
  root: { flex: 1, paddingHorizontal: space.edge, paddingBottom: space.lg },
  area: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  rootCompact: { paddingBottom: space.sm },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  // Big screens.
  wideRoot: { flex: 1, flexDirection: 'row' },
  stage: { flex: 1, alignItems: 'center', gap: 26 },
  // Under the wheel there's the panel, so the wheel's part keeps a sensible height when the window is short.
  stageStacked: { minHeight: 420, paddingBottom: space.section },
  wideActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, minHeight: 48 },
  wideButton: { width: 300 },
  aside: { width: PANEL_WIDTH, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: colors.border },
  asideBody: { gap: space.section + space.xs },
  stackBody: { flexGrow: 1 },
  below: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.section, paddingBottom: 30 },
});
