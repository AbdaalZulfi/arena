import { drawSpin, headToHead, unorderedPairs } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { BookOpen, SlidersHorizontal, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StageButtons } from '@/src/core/cards/CardViewer';
import { diceHost, gatherTable, layTable, rollTable, type DiceTable } from '@/src/core/dice/host';
import type { FaceArt } from '@/src/core/dice/marks';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { faceOf } from '@/src/games/mlbb/faces';
import { asStats } from '@/src/games/mlbb/asStats';
import { useFlushPendingSaves } from '@/src/games/mlbb/saves';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { tabBarHeight } from '@/src/core/shell/tabBar';
import { useOpenMatch } from '@/src/core/tournaments/openMatch';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { SmokePreload } from '@/src/games/mlbb/tournaments/SmokeReveal';
import { SpinSetupSheet } from '@/src/games/mlbb/wheel/SpinSetupSheet';
import { TonightPanel } from '@/src/games/mlbb/wheel/TonightPanel';
import { useTonight, type TonightChange } from '@/src/games/mlbb/wheel/useTonight';
import type { ModuleScreenProps } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, roleLine, space, themeName } from '@/src/theme/tokens';
import { useBackCloses } from '@/src/ui/back';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { SidePanel } from '@/src/ui/SidePanel';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

// The light theme: the table is the page, by day (core/dice).
const DAY = themeName === 'light';

type Role = MlbbBootstrap['roles'][number];
type Member = MlbbBootstrap['core']['members'][number];

interface Result {
  role: Role;
  left: Member;
  right: Member;
  /** The two names as the dice lie, left to right. */
  names: [string, string];
}

/**
 * MLBB Play (PLAN.md 8.1): three dice on a table that is the whole tab, under the header and the tab bar
 * (owner 2026-12-31: dice in place of the wheel, "edge to edge", no Roll button). The table is dark stone in
 * the dark theme and the page itself in the light one, with pale dice (owner 2026-12-31). One die carries
 * the roles, the other two the players' names. Tap the table: they are thrown, go dark, then light one by
 * one, and the role and the pair land as the result, with Face-off under it. The dice are the app's one set
 * (core/dice), lying under this see-through page; a phone that can't draw them gets a plain page.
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
  const signedIn = !!me;
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { wide, gutter } = useLayout();
  const still = useReducedMotion();
  const scale = useUiScale();
  // Tablets and desktops: roll setup opens in a panel from the side (owner 2026-12-19: not spread over the
  // page), from the same button phones open their sheet with.
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const setup = useRef<BottomSheetModal>(null);
  const root = useRef<ComponentRef<typeof View>>(null);
  const { tonight, save } = useTonight(leagueId);
  const [phase, setPhase] = useState<'idle' | 'rolling' | 'done'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [buttons, setButtons] = useState<boolean>(false);
  // On big screens the side panel takes the left: the table's middle is this page's, not the screen's.
  const [shiftX, setShiftX] = useState<number>(0);
  const again = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();
  useFlushPendingSaves(queryClient);
  const dice = useSyncExternalStore(diceHost.subscribe, diceHost.get, diceHost.get);

  const activeMembers = useMemo(() => boot.core.members.filter((m) => m.active), [boot]);
  const activeRoles = useMemo(() => boot.roles.filter((r) => r.active), [boot]);
  const players = activeMembers.filter((m) => !tonight.offPlayers.includes(m.userId));
  const roles = activeRoles.filter((r) => !tonight.offRoles.includes(r.id));
  const pairs = useMemo(() => unorderedPairs(players), [players]);
  const canRoll = roles.length > 0 && pairs.length > 0;
  // The table, unless there is nothing to roll yet or the phone can't draw it.
  const stage = canRoll && !dice.failed;
  // Faces only where they show: the tonight panel on big screens.
  const faces = useMemo(() => {
    if (!wide) return null;
    const matches = asStats(boot.matches);
    return new Map(activeMembers.map((m) => [m.userId, faceOf(boot, matches, m.userId)]));
  }, [wide, boot, activeMembers]);

  const artOf = (r: Role): FaceArt => ({ icon: r.icon ?? 'circle-dot', colour: roleFill(r.name, r.color) });
  // What the dice carry while they wait: tonight's players on two of them, tonight's roles on the one in front.
  const carried = players.map((p) => p.name).join('\n') + '\n\n' + roles.map((r) => r.name + (r.icon ?? '') + (r.color ?? '')).join('\n');
  const table = useMemo<DiceTable | null>(() => {
    if (!stage) return null;
    const names: FaceArt[] = players.map((p) => ({ word: p.name }));
    return { dice: [names, names, roles.map(artOf)], shiftX };
    // `carried` says when the players or the roles have changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, carried, shiftX]);

  const rest = useCallback(() => {
    if (again.current) clearTimeout(again.current);
    again.current = null;
    setPhase('idle');
    setResult(null);
    setButtons(false);
    gatherTable();
  }, []);
  // The table lies under this page only while the page is in view; coming back (from Face-off, from another
  // tab) finds the dice in the hand again.
  useFocusEffect(
    useCallback(() => {
      layTable(table);
      return () => {
        layTable(null);
        rest();
      };
    }, [table, rest]),
  );
  // The dice turned out not to draw on this phone: a roll that was waiting on them is let go.
  useEffect(() => { if (dice.failed) rest(); }, [dice.failed, rest]);
  // A match was saved (or undone): back to a fresh roll.
  const matchCount = boot.matches.length;
  useEffect(() => rest(), [matchCount, rest]);

  // "Tap to roll" breathes; the result lands with a small bounce and washes the screen in the role's colour.
  const breath = useSharedValue<number>(1);
  const landed = useSharedValue<number>(0);
  const wash = useSharedValue<number>(0);
  useEffect(() => {
    if (!still) breath.value = withRepeat(withSequence(withTiming(0.4, { duration: 1300 }), withTiming(1, { duration: 1300 })), -1);
  }, [still, breath]);
  const breathStyle = useAnimatedStyle(() => ({ opacity: breath.value }));
  const landedStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, landed.value * 4), transform: [{ scale: 1.5 - 0.5 * landed.value }] }));
  const washStyle = useAnimatedStyle(() => ({ opacity: wash.value }));

  const roll = () => {
    if (!canRoll || phase === 'rolling') return;
    const met = (a: Member, b: Member) => headToHead(asStats(boot.matches), a.userId, b.userId).played;
    const draw = drawSpin(roles, players, Math.random, tonight.fair ? met : undefined);
    const drawn = { role: draw.role, left: draw.pair.left, right: draw.pair.right };
    const land = (names: [string, string]) => {
      setResult({ ...drawn, names });
      setPhase('done');
      landed.value = 0;
      landed.value = withTiming(1, { duration: still ? 500 : 420, easing: still ? Easing.out(Easing.quad) : Easing.out(Easing.back(2.4)) });
      if (!still) wash.value = withSequence(withTiming(0.2, { duration: 30 }), withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) }));
    };
    setResult(null);
    setButtons(false);
    if (!stage) {
      // No dice to throw: the draw is said plainly.
      land([drawn.left.name, drawn.right.name]);
      setButtons(true);
      return;
    }
    setPhase('rolling');
    let names: [string, string] = [drawn.left.name, drawn.right.name];
    rollTable({
      shows: [{ word: drawn.left.name }, { word: drawn.right.name }, artOf(drawn.role)],
      // The names are read off the dice as they lie: the one on the left first.
      onThrown: (order) => {
        const sides = order.filter((die) => die < 2);
        if (sides[0] === 1) names = [drawn.right.name, drawn.left.name];
      },
      onLanded: () => land(names),
      onOver: () => setButtons(true),
    });
  };

  const openMatch = useOpenMatch(MatchReveal);
  const faceOff = () => {
    if (!result) return;
    if (!me) {
      router.push('/sign-in');
      return;
    }
    openMatch({ leagueId, role: result.role.name, left: result.left.userId, right: result.right.userId }, true);
  };
  // Again: the dice go back in the hand, then are thrown.
  const rollAgain = () => {
    rest();
    again.current = setTimeout(() => {
      again.current = null;
      roll();
    }, stage ? 650 : 0);
  };
  useEffect(() => () => { if (again.current) clearTimeout(again.current); }, []);
  // Back, with a result up: the dice go back in the hand.
  useBackCloses(phase === 'done', rest);

  // A new tonight (Done in the sheet, or any change in the panel) starts a fresh roll.
  const changeTonight = (change: TonightChange) => {
    save(change);
    rest();
  };

  const openSetup = () => (wide ? setSetupOpen(true) : setup.current?.present());
  useHeaderSlot(
    {
      stage,
      // The table has the whole screen from the throw until the dice are back in the hand.
      hidden: stage && phase !== 'idle',
      subtitle: canRoll ? null : 'Set up the dice first',
      actions: (
        <>
          {/* The guide (PLAN.md 8.9): heroes, items and emblems. Signed-in only: its texts are the game's. */}
          {signedIn && <IconButton icon={BookOpen} label="Heroes" onPress={() => router.push('/guide' as Href)} />}
          <IconButton icon={SlidersHorizontal} label="Roll setup" onPress={openSetup} disabled={phase === 'rolling'} />
        </>
      ),
    },
    [stage, canRoll, phase, wide, signedIn],
  );
  const resultColor = result ? roleFill(result.role.name, result.role.color) : colors.text;
  // The role's name: on the dark table pale with its colour glowing round it; on the light page written in its colour.
  const roleInk = DAY ? { color: roleLine(resultColor) } : { textShadowColor: resultColor };
  // The role's name on one line, as large as the screen takes: about 0.46 of its size a letter, plus the spacing.
  const letters = Math.max(1, result?.role.name.length ?? 1);
  const roleSize = Math.max(36, Math.min(84, Math.floor((windowWidth - shiftX * 2 - 56 - 4 * letters) / (0.46 * letters))));

  const setupSheet = wide ? (
    <SidePanel open={setupOpen} title="Roll setup" onClose={() => setSetupOpen(false)}>
      <TonightPanel
        players={activeMembers.map((m) => ({ id: m.userId, name: m.name, hero: faces?.get(m.userId) ?? null }))}
        roles={activeRoles}
        allRoles={boot.roles}
        tonight={tonight}
        onChange={changeTonight}
        disabled={phase === 'rolling'}
      />
    </SidePanel>
  ) : (
    <SpinSetupSheet ref={setup} players={activeMembers.map((m) => ({ id: m.userId, name: m.name }))} roles={activeRoles} tonight={tonight} onDone={changeTonight} />
  );

  if (!stage) {
    // Nothing to roll yet, or no dice on this phone: an ordinary page.
    const ResultIcon = result ? roleIcon(result.role.icon) : null;
    return (
      <View style={[styles.page, { padding: wide ? gutter : space.edge }]}>
        <SmokePreload />
        <View style={styles.middle}>
          {!canRoll &&
            (activeMembers.length < 2 ? (
              <EmptyState
                icon={Users}
                title="Add two players"
                body={me?.role === 'ADMIN' ? 'The dice need two players.' : 'The admin adds them in Settings.'}
                action={me?.role === 'ADMIN' ? { label: 'Add players', onPress: () => router.navigate('/settings') } : undefined}
              />
            ) : (
              <EmptyState
                icon={SlidersHorizontal}
                title={players.length < 2 ? "Pick who's playing" : 'Pick a role'}
                body={players.length < 2 ? 'Turn on two players.' : 'Turn on a role.'}
                action={{ label: 'Open roll setup', onPress: openSetup }}
              />
            ))}
          {canRoll && result && ResultIcon && (
            <View style={styles.plain} accessible accessibilityLabel={`${result.role.name} round, ${result.names[0]} against ${result.names[1]}`}>
              <ResultIcon size={40} strokeWidth={2} color={roleLine(roleFill(result.role.name, result.role.color))} />
              <Text variant="title">{result.role.name}</Text>
              <Text muted>{result.names[0]} vs {result.names[1]}</Text>
            </View>
          )}
        </View>
        {canRoll && (
          <View style={styles.plainButtons}>
            {result && <Button title="Face-off" onPress={faceOff} />}
            <Button title={result ? 'Roll again' : 'Roll'} kind={result ? 'quiet' : 'primary'} onPress={roll} />
          </View>
        )}
        {setupSheet}
      </View>
    );
  }

  return (
    <View
      ref={root}
      style={styles.stage}
      onLayout={() => root.current?.measureInWindow((x, _y, w) => setShiftX(Math.round(x + w / 2 - windowWidth / 2)))}>
      <SmokePreload />
      <Pressable style={StyleSheet.absoluteFill} onPress={roll} disabled={phase !== 'idle'} accessibilityRole="button" accessibilityLabel="The dice. Tap to roll." />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: resultColor }, washStyle]} />
      {phase === 'idle' && (
        <Animated.View pointerEvents="none" style={[styles.hint, { bottom: (wide ? insets.bottom : tabBarHeight(scale, insets.bottom)) + 30 }, breathStyle]}>
          <Text fixed style={styles.hintText}>Tap to roll</Text>
        </Animated.View>
      )}
      {phase === 'done' && result && (
        <Animated.View
          pointerEvents="none"
          style={[styles.landed, { bottom: insets.bottom + 96 }, landedStyle]}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${result.role.name} round, ${result.names[0]} against ${result.names[1]}`}>
          <Text fixed numberOfLines={1} adjustsFontSizeToFit style={[styles.role, { fontSize: roleSize, lineHeight: roleSize }, roleInk]}>{result.role.name}</Text>
          <Text fixed style={styles.pair}>
            {result.names[0]}
            <Text fixed style={styles.vs}>{'  vs  '}</Text>
            {result.names[1]}
          </Text>
        </Animated.View>
      )}
      {phase === 'done' && buttons && (
        <View style={[styles.foot, { bottom: insets.bottom + 24 }]}>
          <StageButtons page actions={[{ label: 'Face-off', onPress: faceOff }, { label: 'Roll again', quiet: true, onPress: rollAgain }]} />
        </View>
      )}
      {setupSheet}
    </View>
  );
}

const styles = StyleSheet.create({
  // The table is under this page: the page itself is only what is said over it.
  stage: { flex: 1, backgroundColor: 'transparent' },
  hint: { position: 'absolute', left: space.edge, right: space.edge, alignItems: 'center' },
  hintText: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: 4, color: colors.text, textAlign: 'center' },
  landed: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 4 },
  // The padding is room for the glow: Android cuts a text's shadow off at the text's own box.
  role: { fontFamily: fonts.display, fontSize: 84, lineHeight: 84, letterSpacing: 4, color: colors.text, textAlign: 'center', textTransform: 'uppercase', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: DAY ? 0 : 26, paddingHorizontal: 20, paddingVertical: 20, marginVertical: -20, alignSelf: 'stretch' },
  pair: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 2.5, color: DAY ? colors.text : '#D1D5DB', textAlign: 'center', textTransform: 'uppercase' },
  vs: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: DAY ? '#9AA1AD' : '#6B7280' },
  foot: { position: 'absolute', left: space.edge, right: space.edge },
  // Without the table: an ordinary page on the app's own background.
  page: { flex: 1, backgroundColor: colors.bg, gap: space.lg },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plain: { alignItems: 'center', gap: space.sm },
  plainButtons: { gap: space.sm, alignSelf: 'center', width: '100%', maxWidth: 440 },
});
