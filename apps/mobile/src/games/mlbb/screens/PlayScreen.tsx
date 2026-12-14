import { drawSpin, headToHead, unorderedPairs } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Dices, Play as PlayIcon, RotateCcw, SlidersHorizontal, Users } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { useFlushPendingSaves } from '@/src/games/mlbb/saves';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { PlayTournamentCard } from '@/src/games/mlbb/tournaments/PlayTournamentCard';
import { SpinSetupSheet } from '@/src/games/mlbb/wheel/SpinSetupSheet';
import { useTonight } from '@/src/games/mlbb/wheel/useTonight';
import { Wheel, type WheelHandle } from '@/src/games/mlbb/wheel/Wheel';
import type { ModuleScreenProps } from '@/src/games/registry';
import { useUiScale } from '@/src/theme/scale';
import { colors, iconSize, iconStroke, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

type Role = MlbbBootstrap['roles'][number];
type Member = MlbbBootstrap['core']['members'][number];

interface Result {
  role: Role;
  left: Member;
  right: Member;
}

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
  const { width } = useWindowDimensions();
  const wheel = useRef<WheelHandle>(null);
  const setup = useRef<BottomSheetModal>(null);
  const resultSheet = useRef<BottomSheetModal>(null);
  const resultOpen = useRef<boolean>(false);
  const scale = useUiScale();
  // Small windows give the Spin button's room to the wheel; you tap the wheel instead.
  const compact = scale < 0.9;
  const { tonight, save } = useTonight(leagueId);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'done'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [areaHeight, setAreaHeight] = useState<number>(0);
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

  // PLAN.md 8.1: the wheel takes whatever height is left. The pointer sits 10 px above it, so leave
  // room for that too; it never grows past the space (it used to, and the header clipped its top).
  const size = Math.round(Math.max(96, Math.min(520, width - space.sm * 2, areaHeight - 18)));

  const spin = () => {
    if (!canSpin || phase === 'spinning') return;
    const draw = drawSpin(roles, players);
    setPhase('spinning');
    setResult(null);
    if (resultOpen.current) resultSheet.current?.dismiss();
    wheel.current?.spinTo(draw.roleIndex, draw.pairIndex, () => {
      setResult({ role: draw.role, left: draw.pair.left, right: draw.pair.right });
      setPhase('done');
      // The draw comes up in a sheet over the wheel, with Face-off (hold the wheel to spin again).
      setTimeout(() => {
        resultOpen.current = true;
        resultSheet.current?.present();
      }, 150);
    });
  };

  const faceOff = () => {
    if (!result) return;
    if (resultOpen.current) resultSheet.current?.dismiss();
    if (!me) {
      router.push('/sign-in');
      return;
    }
    router.push({
      pathname: '/face-off',
      params: { leagueId: String(leagueId), role: result.role.name, left: String(result.left.userId), right: String(result.right.userId) },
    });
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
      actions: <IconButton icon={SlidersHorizontal} label="Spin setup" onPress={() => setup.current?.present()} disabled={phase === 'spinning'} />,
    },
    [step, phase],
  );
  const statsMatches = useMemo(
    () => boot.matches.map((m) => ({ ...m, role: m.role ?? null, character1Id: m.character1Id ?? null, character2Id: m.character2Id ?? null })),
    [boot],
  );
  const h2h = result ? headToHead(statsMatches, result.left.userId, result.right.userId) : null;
  const resultColor = result ? roleLine(roleFill(result.role.name, result.role.color)) : colors.text;

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>
      <PlayTournamentCard leagueId={leagueId} boot={boot} />

      <View style={styles.area} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
        {areaHeight > 0 && canSpin && (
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
          />
        )}
        {!canSpin &&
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
              action={{ label: 'Open spin setup', onPress: () => setup.current?.present() }}
            />
          ))}
      </View>

      {!compact &&
        (phase === 'done' && result ? (
          // After a spin (user decision 2026-12-12): spin again is a round icon, Face-off goes forward.
          <View style={styles.bottomRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Spin again"
              onPress={spin}
              disabled={!canSpin}
              style={({ pressed }) => [styles.spinAgain, pressed && styles.pressedButton]}>
              <RotateCcw size={iconSize.md} strokeWidth={2.25} color={colors.text} />
            </Pressable>
            <View style={styles.flex}>
              <Button title="Face-off" onPress={faceOff} />
            </View>
          </View>
        ) : (
          <Button title="Spin" onPress={spin} disabled={!canSpin} busy={phase === 'spinning'} />
        ))}

      {/* The draw: who and which round on the left, Face-off on the right. Hold the wheel to spin again. */}
      <Sheet
        ref={resultSheet}
        onDismiss={() => (resultOpen.current = false)}
        closable={false}
        title={result ? `${result.role.name} round` : 'The draw'}
        heading={
          result ? (
            <View accessible accessibilityLabel={`${result.role.name} round, ${result.left.name} versus ${result.right.name}`}>
              <View style={styles.roleLine}>
                <ResultIcon size={iconSize.sm} strokeWidth={iconStroke} color={resultColor} />
                <Text variant="label" color={resultColor}>
                  {result.role.name} round
                </Text>
              </View>
              <Text variant="heading" numberOfLines={1}>
                {result.left.name} vs {result.right.name}
              </Text>
            </View>
          ) : undefined
        }
        actions={
          result ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to Face-off"
              onPress={faceOff}
              style={({ pressed }) => [styles.go, pressed && styles.pressed]}>
              <PlayIcon size={iconSize.md} strokeWidth={iconStroke} color={colors.onAccent} />
            </Pressable>
          ) : undefined
        }>
        {result && h2h && !compact && (
          <Text muted numeric>
            Head to head {h2h.aWins}–{h2h.bWins}
          </Text>
        )}
      </Sheet>

      <SpinSetupSheet
        ref={setup}
        players={activeMembers.map((m) => ({ id: m.userId, name: m.name }))}
        roles={activeRoles}
        tonight={tonight}
        onDone={(next) => {
          save(next);
          setPhase('idle');
          setResult(null);
        }}
      />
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
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  rootCompact: { paddingBottom: space.sm },
  roleLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  go: { width: space.touch, height: space.touch, borderRadius: space.touch / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, marginRight: space.sm },
  pressed: { opacity: 0.75 },
});
