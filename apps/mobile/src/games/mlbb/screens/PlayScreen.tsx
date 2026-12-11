import { drawSpin, unorderedPairs } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Dices, RotateCcw, SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { useFlushPendingSaves } from '@/src/games/mlbb/saves';
import { seasonLine } from '@/src/games/mlbb/seasonLine';
import { SpinSetupSheet } from '@/src/games/mlbb/wheel/SpinSetupSheet';
import { useTonight } from '@/src/games/mlbb/wheel/useTonight';
import { Wheel, type WheelHandle } from '@/src/games/mlbb/wheel/Wheel';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, iconSize, iconStroke, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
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
 * MLBB Play (PLAN.md 8.1): the season line, the wheel, one Spin button and, after a spin, the
 * drawn role and pair with Face-off. Must fit one phone screen without scrolling.
 */
export function PlayScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league." />;
  return <Play leagueId={leagueId} boot={boot.data} />;
}

function Play({ leagueId, boot }: { leagueId: number; boot: MlbbBootstrap }) {
  const router = useRouter();
  const { me } = useSession();
  const { width } = useWindowDimensions();
  const wheel = useRef<WheelHandle>(null);
  const setup = useRef<BottomSheetModal>(null);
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
  const size = Math.round(Math.min(440, Math.max(220, Math.min(width - space.edge * 2, areaHeight - 16))));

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
  const resultColor = result ? roleLine(roleFill(result.role.name, result.role.color)) : colors.text;

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <Text variant="label" muted numeric style={styles.flex} numberOfLines={1}>
          {seasonLine(boot)}
        </Text>
        <IconButton
          icon={SlidersHorizontal}
          label="Spin setup"
          onPress={() => setup.current?.present()}
          disabled={phase === 'spinning'}
        />
      </View>

      <View style={styles.area} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
        {areaHeight > 0 && canSpin && (
          <Wheel
            ref={wheel}
            size={size}
            roles={roles.map((r) => ({ name: r.name, fill: roleFill(r.name, r.color) }))}
            pairs={pairs.map(([a, b]) => [a.name, b.name])}
            hubIcon={ResultIcon}
            hubIconColor={resultColor}
            hubLabel={phase === 'done' && result ? `Go to face-off: ${result.role.name} round, ${result.left.name} vs ${result.right.name}` : 'Spin the wheel'}
            onHubPress={phase === 'done' ? faceOff : spin}
            hubDisabled={phase === 'spinning'}
          />
        )}
        {!canSpin && <Text muted>Open Spin setup to pick at least two players and a role.</Text>}
      </View>

      <View style={styles.result} accessibilityLiveRegion="polite">
        {result && (
          <>
            <View style={styles.roleLine}>
              <ResultIcon size={iconSize.sm} strokeWidth={iconStroke} color={resultColor} />
              <Text variant="label" color={resultColor}>
                {result.role.name} round
              </Text>
            </View>
            <Text variant="heading" numberOfLines={1}>
              {result.left.name} vs {result.right.name}
            </Text>
          </>
        )}
      </View>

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
  root: { flex: 1, paddingHorizontal: space.edge, paddingBottom: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  result: { height: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
  roleLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
