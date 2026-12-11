import { drawSpin, unorderedPairs } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Dices, RotateCcw, SlidersHorizontal, Users } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { useFlushPendingSaves } from '@/src/games/mlbb/saves';
import { seasonLine } from '@/src/games/mlbb/seasonLine';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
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

  // PLAN.md 8.1: the wheel takes whatever height is left, clamped 220–440.
  const size = Math.round(Math.min(520, Math.max(150, Math.min(width - space.sm * 2, areaHeight - 8))));

  const spin = () => {
    if (!canSpin || phase === 'spinning') return;
    const draw = drawSpin(roles, players);
    setPhase('spinning');
    setResult(null);
    wheel.current?.spinTo(draw.roleIndex, draw.pairIndex, () => {
      setResult({ role: draw.role, left: draw.pair.left, right: draw.pair.right });
      setPhase('done');
    });
  };

  const faceOff = () => {
    if (!result) return;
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
  // The season line and spin setup live in the shared header (spin again too, on small screens).
  const spinRef = useRef(spin);
  spinRef.current = spin;
  const season = seasonLine(boot);
  useHeaderSlot(
    {
      subtitle: season,
      actions: (
        <>
          {compact && phase === 'done' && <IconButton icon={RotateCcw} label="Spin again" onPress={() => spinRef.current()} />}
          <IconButton icon={SlidersHorizontal} label="Spin setup" onPress={() => setup.current?.present()} disabled={phase === 'spinning'} />
        </>
      ),
    },
    [season, compact, phase],
  );
  const resultColor = result ? roleLine(roleFill(result.role.name, result.role.color)) : colors.text;

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>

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

      <View style={[styles.result, compact && styles.resultCompact]} accessibilityLiveRegion="polite">
        {result && (
          <>
            <View style={styles.roleLine}>
              <ResultIcon size={iconSize.sm} strokeWidth={iconStroke} color={resultColor} />
              <Text variant="label" color={resultColor}>
                {result.role.name} round
              </Text>
            </View>
            <Text variant={compact ? "subheading" : "heading"} numberOfLines={1}>
              {result.left.name} vs {result.right.name}
            </Text>
          </>
        )}
      </View>

      {compact ? (
        // Small windows: one line, the same before and after a spin, so the wheel never jumps.
        <View style={styles.hint}>
          {canSpin && (
            <Text variant="small" muted accessibilityLiveRegion="polite">
              {phase === 'spinning' ? 'Spinning…' : phase === 'done' ? 'Tap the wheel for Face-off' : 'Tap the wheel to spin'}
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.buttons}>
          {phase === 'done' ? (
            <>
              <IconButton icon={RotateCcw} label="Spin again" onPress={spin} />
              <View style={styles.flex}>
                <Button title="Face-off" onPress={faceOff} />
              </View>
            </>
          ) : (
            <View style={styles.flex}>
              <Button title="Spin" onPress={spin} disabled={!canSpin} busy={phase === 'spinning'} />
            </View>
          )}
        </View>
      )}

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
  hint: { height: 24, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1, paddingHorizontal: space.edge, paddingBottom: space.lg },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  result: { height: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  resultCompact: { height: 44 },
  rootCompact: { paddingBottom: space.sm },
  roleLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
