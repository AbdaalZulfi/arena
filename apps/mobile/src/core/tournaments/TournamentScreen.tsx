import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Check, ChevronDown, ChevronLeft, ChevronUp, CircleX, Crown, EllipsisVertical, Play, RotateCcw, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { apiMessage } from '@/src/core/apiError';
import { Challenges } from '@/src/core/tournaments/Challenges';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi, useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { entriesOpen, FORMAT_NAMES, useTournamentAction, useTournaments, type Tournament } from '@/src/core/tournaments/api';
import { Bracket } from '@/src/core/tournaments/Bracket';
import { LivesRoll } from '@/src/core/tournaments/LivesRoll';
import { ChampionPoster, NowCard, Numbers, Prize, Where, WhosIn } from '@/src/core/tournaments/OverviewParts';
import { MatchCards } from '@/src/core/cards/MatchCards';
import { RoundsView, type Part } from '@/src/core/tournaments/RoundsView';
import { gameModules } from '@/src/games/registry';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import { IconPlate } from '@/src/ui/IconPlate';
import { useToast } from '@/src/ui/Toast';

const FADE_H = 56;
/** The bracket pictures are drawn for a phone; on wide screens they grow up to this, centred in their column. */
const TOWER_MAX = 640;

const STATUS: Record<string, string> = { announced: 'Entries open', live: 'Live', finished: 'Finished', cancelled: 'Cancelled' };

/**
 * One tournament, as a page (PLAN.md 8.7): its title, who defends it, who's in, and the next step.
 * Players join or leave while entries are open; the admin starts it, crowns the champion or cancels.
 * Tablets and desktops (PLAN.md 8, 2026-12-17): no Overview | Bracket tabs. Desktop: the bracket on the
 * left, and a column on the right with your turn, the played matches and the rest of Overview. Tablet: your
 * turn, the bracket, then the played matches in two columns. It's a stack page, outside the tabs' side
 * panel, so its content is as wide as a tab's page would be, centred.
 */
type Tab = 'overview' | 'rounds' | 'bracket';

export function TournamentScreen({ id, startOn = 'overview' }: { id: number; startOn?: Tab }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const { current } = useLeague();
  const leagueId = current?.id ?? null;
  const list = useTournaments(leagueId);
  const core = useLeagueCore(leagueId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));
  const [tab, setTab] = useState<Tab>(startOn);
  const { wide, desktop, pageWidth, gutter } = useLayout();
  const { width: window } = useWindowDimensions();
  const pageW = pageWidth - gutter * 2;

  // The big title shrinks into the top bar as you scroll (user decision 2026-12-16), and the tabs stick
  // under it, so the bracket gets the screen. heroH: the title block's height.
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue<number>(0);
  const heroH = useSharedValue<number>(160);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const heroStyle = useAnimatedStyle(() => {
    const p = interpolate(y.value, [0, heroH.value], [0, 1], Extrapolation.CLAMP);
    return { opacity: interpolate(p, [0.45, 0.85], [1, 0], Extrapolation.CLAMP), transform: [{ translateX: 30 * p }, { scale: 1 - 0.45 * p }] };
  });
  const barStyle = useAnimatedStyle(() => {
    const p = interpolate(y.value, [heroH.value * 0.6, heroH.value * 0.95], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: 16 * (1 - p) }] };
  });
  const fadeStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [heroH.value * 0.7, heroH.value + 10], [0, 1], Extrapolation.CLAMP) }));
  const switchTab = (k: Tab) => {
    setTab(k);
    // Start the other tab at its top, with the header as it is.
    if (y.value > heroH.value) scroller.current?.scrollTo({ y: heroH.value, animated: false });
  };

  const t = list.data?.find((x) => x.id === id);
  const cancelSheet = useRef<BottomSheetModal>(null);
  const menuSheet = useRef<BottomSheetModal>(null);
  const crownSheet = useRef<BottomSheetModal>(null);
  const restartSheet = useRef<BottomSheetModal>(null);
  const api = useApi();
  const queryClient = useQueryClient();
  const [menuBusy, setMenuBusy] = useState<'start' | 'restart' | 'crown' | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [champion, setChampion] = useState<number | null>(null);
  const act = useTournamentAction(leagueId ?? 0);
  const toast = useToast();
  const [cancelBusy, setCancelBusy] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const canCancel = !!t && me?.role === 'ADMIN' && (t.status === 'announced' || t.status === 'live');
  const cancel = async () => {
    if (!t) return;
    setCancelBusy(true);
    setCancelError(null);
    const message = await act(t.id, 'cancel');
    setCancelBusy(false);
    if (message) return setCancelError(message);
    cancelSheet.current?.dismiss();
    toast.show({ message: 'Tournament cancelled.' });
  };
  // The ⋮ menu (user decision 2026-12-14): the admin's rare actions, each in one place.
  const openFromMenu = (sheet: { current: BottomSheetModal | null }) => {
    menuSheet.current?.dismiss();
    setMenuError(null);
    setTimeout(() => sheet.current?.present(), 250);
  };
  const startNow = async () => {
    if (!t) return;
    setMenuBusy('start');
    setMenuError(null);
    const message = await act(t.id, 'start');
    setMenuBusy(null);
    if (message) return setMenuError(message);
    menuSheet.current?.dismiss();
    toast.show({ message: 'Started. Entries are closed.' });
  };
  // Only while nobody has played in it (the server says so too): the same title and players, drawn again.
  const canRestart = !!t && t.status === 'live' && t.format !== 'challenge' && t.series.every((s) => s.matchIds.length === 0);
  const restart = async () => {
    if (!t) return;
    setMenuBusy('restart');
    setMenuError(null);
    const message = await act(t.id, 'restart');
    setMenuBusy(null);
    if (message) return setMenuError(message);
    restartSheet.current?.dismiss();
    toast.show({ message: `${t.title} starts over.` });
  };
  const crown = async () => {
    if (!t || champion === null || !leagueId) return;
    setMenuBusy('crown');
    setMenuError(null);
    const r = await api.POST('/v1/leagues/{leagueId}/tournaments/{id}/crown', {
      params: { path: { leagueId, id: t.id } },
      body: { championId: champion },
    });
    await queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
    await queryClient.invalidateQueries({ queryKey: ['titles', leagueId] });
    setMenuBusy(null);
    if (!r.response.ok) return setMenuError(apiMessage(r.error, "Couldn't crown the champion."));
    crownSheet.current?.dismiss();
    toast.show({ message: `${core.data?.members.find((m) => m.userId === champion)?.name ?? 'They'} wins ${t.title}.` });
  };
  const top = (
    <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
      <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      <Animated.View style={[styles.flex, barStyle]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {t && <Text fixed style={styles.barTitle} numberOfLines={1}>{t.title}</Text>}
      </Animated.View>
      {canCancel && <IconButton icon={EllipsisVertical} label="Tournament options" onPress={() => menuSheet.current?.present()} />}
    </View>
  );
  if (!leagueId || list.isPending) return <View style={styles.root}>{top}<StateView loading /></View>;
  const Panel = current ? gameModules[current.gameId]?.TournamentPanel : undefined;
  if (!t) return <View style={styles.root}>{top}<StateView message="This tournament isn't in this league." /></View>;

  const nameOf = (uid: number | null | undefined) => core.data?.members.find((m) => m.userId === uid)?.name ?? 'A player';
  const hasRounds = t.series.length > 0;
  // Phones: Overview · Rounds · Bracket (user request 2026-12-17: the Rounds tab back, with each match game by game).
  const shownTab: Tab = hasRounds ? tab : 'overview';
  const isAdmin = me?.role === 'ADMIN';
  const roles = core.data?.game.definition.defaultRoles ?? [];

  // Lucky Lives: your dice, until you have thrown them.
  const roll = <LivesRoll tournament={t} leagueId={leagueId} myId={me?.id ?? null} />;

  // Overview's parts, shared by the phone's tabs and the wide layouts.
  const bracket = (width?: number) => (
    <Bracket tournament={t} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} scoreLabel={core.data?.game.definition.score.label ?? 'points'}
      myId={me?.id ?? null} width={width} />
  );
  const Face = current ? gameModules[current.gameId]?.ProfileAvatar : undefined;
  const scoreLabel = core.data?.game.definition.score.label ?? 'points';
  const part = { tournament: t, leagueId, nameOf, myId: me?.id ?? null };
  const finished = t.status === 'finished' && t.championUserId != null;
  const isChallenge = t.format === 'challenge';
  // Phones: the page less its edges.
  const phoneW = window - space.edge * 2;
  const championBlock = finished && <ChampionPoster {...part} face={Face} />;
  const numbers = finished && <Numbers {...part} gameId={current?.gameId} scoreLabel={scoreLabel} />;
  const now = t.status === 'live' && (
    <NowCard {...part} gameId={current?.gameId} isAdmin={isAdmin} scoreLabel={scoreLabel} roles={roles} width={phoneW} onRounds={() => switchTab('rounds')} />
  );
  const where = hasRounds && !isChallenge && t.status !== 'cancelled' && <Where {...part} face={Face} />;
  // A Challenge shows its two titles itself.
  const prize = (width: number) => !isChallenge && <Prize {...part} width={width} heading={t.status === 'live'} />;
  const rounds = (wideAs?: { width: number; parts: Part[]; playedColumns?: 1 | 2; horizontal?: boolean }) => hasRounds && (
    <RoundsView tournament={t} leagueId={leagueId} gameId={current?.gameId} nameOf={nameOf} roles={roles}
      myId={me?.id ?? null} isAdmin={isAdmin} {...wideAs} />
  );
  const panel = Panel && <Panel leagueId={leagueId} tournament={t} myId={me?.id ?? null} />;
  const how = <HowItWorks key={hasRounds ? 'on' : 'before'} format={t.format} players={t.entries.length} openAtFirst={!hasRounds}>{panel}</HowItWorks>;
  // A Challenge: who called out whom and the two titles; while it waits, its holder picks the second one here.
  const challenge = t.format === 'challenge' ? <Challenges tournamentId={t.id} /> : null;
  // With rounds, everyone is under Where it stands.
  const players = !hasRounds && <WhosIn {...part} face={Face} />;
  const actions = (
    <Actions tournament={t} leagueId={leagueId} myId={me?.id ?? null} isAdmin={isAdmin} onStart={() => void startNow()} starting={menuBusy === 'start'}
      isMember={!!me && !!core.data?.members.some((m) => m.userId === me.id && m.active)} />
  );

  const sheets = (
    <>
      {/* A card played on you in one of your open matches lands here, on any tab (owner 2026-12-18: the
          notification opens this page, and the card waits for your answer). */}
      {t.status === 'live' && me && t.series
        .filter((s) => s.winnerId == null && s.player1Id != null && s.player2Id != null && (s.player1Id === me.id || s.player2Id === me.id))
        .map((s) => (
          <MatchCards key={s.id} button={false} leagueId={leagueId} seriesId={s.id} opponentName={nameOf(s.player1Id === me.id ? s.player2Id : s.player1Id)} />
        ))}
        <Sheet ref={menuSheet} title={t.title} onDismiss={() => setMenuError(null)}>
          <View style={styles.menu}>
            {t.status === 'announced' && t.format !== 'challenge' && (
              <MenuRow icon={Play} title="Start" summary={t.entries.length < 2 ? 'Needs two players in.' : 'Everyone in plays; entries close.'}
                disabled={t.entries.length < 2} busy={menuBusy === 'start'} onPress={() => void startNow()} />
            )}
            {canRestart && (
              <MenuRow icon={RotateCcw} title="Start over" summary="Same title and players, everything drawn again." onPress={() => openFromMenu(restartSheet)} />
            )}
            {t.status === 'live' && (
              <MenuRow icon={Crown} title="Crown" summary="Settle it by hand." divider={canRestart} onPress={() => openFromMenu(crownSheet)} />
            )}
            <MenuRow icon={CircleX} title="Cancel" summary="Nobody wins the title." danger divider onPress={() => openFromMenu(cancelSheet)} />
          </View>
          {menuError && <Text color={colors.danger}>{menuError}</Text>}
        </Sheet>
  
        <Sheet ref={crownSheet} title="Who won?" onDismiss={() => setChampion(null)}>
          <View style={styles.menu}>
            {t.entries.map((e, i) => (
              <Pressable key={e.userId} accessibilityRole="radio" accessibilityLabel={nameOf(e.userId)} accessibilityState={{ checked: champion === e.userId }}
                onPress={() => setChampion(e.userId)} style={({ pressed }) => [styles.choice, i > 0 && styles.divider, pressed && styles.pressed]}>
                <Text style={styles.flex}>{nameOf(e.userId)}</Text>
                {champion === e.userId && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
              </Pressable>
            ))}
          </View>
          {menuError && <Text color={colors.danger}>{menuError}</Text>}
          <Button title='Crown' disabled={champion === null} busy={menuBusy === 'crown'} onPress={() => void crown()} />
        </Sheet>
  
        <Sheet ref={restartSheet} title="Start over?" onDismiss={() => setMenuError(null)}>
          <Text muted>{t.format === 'lucky_lives' ? 'Everyone rolls their lives again and gets new hands. Hero picks and power cards played in it are undone.' : 'Everyone gets new hands. Hero picks and power cards played in it are undone.'}</Text>
          {menuError && <Text color={colors.danger}>{menuError}</Text>}
          <Button title="Start over" busy={menuBusy === 'restart'} onPress={() => void restart()} />
        </Sheet>

        <Sheet ref={cancelSheet} title="Cancel the tournament?">
          <Text muted>Nobody wins {t.title}. It stays as it is.</Text>
          {cancelError && <Text color={colors.danger}>{cancelError}</Text>}
          <Button title="Cancel" kind="danger" busy={cancelBusy} onPress={cancel} />
        </Sheet>
    </>
  );

  // Desktop: a column on the right, 420 px (360 under 1280), beside the bracket.
  const slim = window < PANEL_MIN;
  const sideW = slim ? 360 : 420;
  const gap = slim ? 28 : 32;
  const mainW = pageW - sideW - gap;
  const wideBody = !wide ? null : desktop ? (
    <View style={[styles.columns, { gap }]}>
      <View style={[styles.stack, { width: mainW }]}>
        {hasRounds ? bracket(Math.min(mainW, TOWER_MAX)) : <>{prize(Math.min(mainW, TOWER_MAX))}{players}{actions}</>}
      </View>
      <View style={[styles.stack, { width: sideW }]}>
        {rounds({ width: sideW, parts: ['stage', 'turn', 'others', 'played'] })}
        {numbers}
        {challenge}
        {hasRounds && prize(sideW)}
        {how}
        {hasRounds && actions}
      </View>
    </View>
  ) : (
    <View style={styles.stack}>
      {rounds({ width: pageW, parts: ['turn'], horizontal: true })}
      {hasRounds && bracket(Math.min(pageW, TOWER_MAX))}
      {rounds({ width: pageW, parts: ['stage', 'others', 'played'], playedColumns: 2 })}
      {numbers}
      {challenge}
      {prize(Math.min(pageW, TOWER_MAX))}
      {players}
      {actions}
      {how}
    </View>
  );

  if (wide) {
    return (
      <View style={styles.root}>
        {roll}
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48 }}>
          <View style={[styles.page, { width: pageW }]}>
            <View style={styles.topWide}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
              <View style={styles.flex}>
                <Text fixed accessibilityRole="header" style={styles.titleWide} numberOfLines={2}>
                  {t.title}
                </Text>
                {/* The champion sits on the throne in the bracket beside this, so here it's just how they took it. */}
                <Text muted numberOfLines={1}>
                  {[FORMAT_NAMES[t.format] ?? t.format, STATUS[t.status] ?? t.status,
                    t.status === 'finished'
                      ? t.defenderUserId === t.championUserId
                        ? `${nameOf(t.championUserId)} defended it`
                        : t.defenderUserId
                          ? `${nameOf(t.championUserId)} took it from ${nameOf(t.defenderUserId)}`
                          : `${nameOf(t.championUserId)} is the first to hold it`
                      : t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : 'A new title'].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {canCancel && <IconButton icon={EllipsisVertical} label="Tournament options" onPress={() => menuSheet.current?.present()} />}
            </View>
            {wideBody}
          </View>
        </ScrollView>
        {sheets}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {roll}
      {top}
      <Animated.ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={16} stickyHeaderIndices={hasRounds ? [1] : undefined}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.section }}>
        <Animated.View style={[styles.hero, heroStyle]} onLayout={(e) => (heroH.value = e.nativeEvent.layout.height)}>
          <Text variant="small" muted>
            {`${FORMAT_NAMES[t.format] ?? t.format} · ${STATUS[t.status] ?? t.status}`}
          </Text>
          <Text fixed accessibilityRole="header" style={styles.title}>
            {t.title}
          </Text>
          {t.status !== 'finished' && (
            <View style={styles.line}>
              <Crown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
              <Text muted={!t.defenderUserId}>{t.defenderUserId ? `${nameOf(t.defenderUserId)} defends it` : 'A new title'}</Text>
            </View>
          )}
        </Animated.View>

        {hasRounds && (
          <View style={styles.tabsBar}>
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['overview', 'rounds', 'bracket'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: shownTab === k }} onPress={() => switchTab(k)}
                style={[styles.tab, shownTab === k && styles.tabOn]}>
                <Text variant="label" color={shownTab === k ? colors.text : colors.textMuted}>
                  {k === 'overview' ? 'Overview' : k === 'rounds' ? 'Rounds' : t.format === 'round_robin' ? 'Standings' : t.format === 'lucky_lives' ? 'Lives' : t.format === 'king_of_the_hill' ? 'The hill' : 'Bracket'}
                </Text>
              </Pressable>
            ))}
          </View>
          {/* What scrolls under the tabs melts away instead of being cut. */}
          <Animated.View style={[styles.fade, fadeStyle]} pointerEvents="none">
            <Svg width="100%" height={FADE_H}>
              <Defs>
                <LinearGradient id="underTabs" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.bg} stopOpacity={1} />
                  <Stop offset="0.35" stopColor={colors.bg} stopOpacity={0.75} />
                  <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height={FADE_H} fill="url(#underTabs)" />
            </Svg>
          </Animated.View>
          </View>
        )}

        <View style={styles.content}>
        {shownTab === 'bracket' ? (
          bracket()
        ) : shownTab === 'rounds' ? (
          rounds()
        ) : (
          <>
            {championBlock}
            {numbers}
            {now}
            {where}
            {challenge}
            {prize(phoneW)}
            {players}
            {actions}
            {how}
          </>
        )}
        </View>
      </Animated.ScrollView>

      {sheets}
    </View>
  );
}

const STEPS: Record<string, string[]> = {
  climb: [
    'Qualifier: everyone plays everyone, one game each.',
    'The table sets the seeds.',
    'The lowest seed climbs: best of 3 a rung.',
    'Seed 1 waits at the top, 1–0 up. The final is best of 5.',
    'Every game has its own role and new hands.',
  ],
  challenge: [
    'Called out with the Challenge card: the holder has to defend.',
    'Both put a title on the line. The holder picks which of the challenger\'s.',
    'One match, best of 5. Every game has its own role and new hands.',
    'No power cards in it. The winner takes the other\'s title and its power-up.',
  ],
  double_elim: [
    'Group stage: everyone plays everyone once. It sets the seeds.',
    'Upper bracket: seed 2 vs seed 3, the winner meets seed 1. Best of 3.',
    'Lose once and you drop to the lower bracket. Lose twice and you\'re out.',
    'Grand final: upper winner vs lower winner, best of 5, from 0–0.',
    'Every game has its own role and new hands.',
  ],
  lucky_lives: [
    'Everyone starts at 10 lives and rolls three dice: a skull is one less, swords one more, a 0 nothing.',
    'Three skulls: 6. Three swords: 14.',
    'Each round everyone plays everyone, one game each.',
    'Every death costs a life, even if you win. Lose without dying and it still costs one.',
    'From round 4, every loss costs at least 2 lives.',
    'You only lose your last life by losing a game. Win and you stay in.',
    'Out of lives, you\'re out. The last one in takes the title.',
    'Round 5 is the last: the most lives wins. Level? One game decides it.',
  ],
  king_of_the_hill: [
    'Everyone plays everyone once. Most wins is the first king.',
    'The others line up in the order they finished.',
    'First in line plays the king. Whoever loses goes to the back.',
    'Win as king and it counts. Taking the hill doesn\'t.',
    'Lose the hill and you keep your wins. First to 3 wins as king takes the title.',
    'Every game has a random role and new hands.',
  ],
  round_robin: [
    'Everyone plays everyone, one game each.',
    'Every round has its own role.',
    'Most wins takes the title.',
    'Level at the top? One game decides it.',
  ],
};

/** The format's gist, one line, when How it works is closed. */
const GIST: Record<string, string> = {
  climb: 'Qualifier, then climb the ladder to the title.',
  round_robin: 'Everyone plays everyone. Most wins takes it.',
  lucky_lives: 'Every death costs a life. 5 rounds at most.',
  king_of_the_hill: 'Take the hill and hold it. 3 wins as king takes it.',
  double_elim: 'Lose twice and you\'re out. Grand final best of 5.',
  challenge: 'Best of 5, title against title, no cards.',
};

/**
 * How it works as a panel (user decision 2026-12-14): closed it's one row with the format's gist;
 * a tap opens the numbered one-liners, with the module's part under them (how heroes work, the bans). Open
 * from the start while the tournament hasn't begun (owner 2027-01-02).
 */
function HowItWorks({ format, players, openAtFirst, children }: { format: string; players: number; openAtFirst?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState<boolean>(!!openAtFirst);
  // With exactly 3 players The Climb's qualifier goes round twice (PLAN.md 3.9).
  const steps = (STEPS[format] ?? []).map((step, i) =>
    format === 'climb' && i === 0 && players === 3 ? 'Qualifier: everyone plays everyone twice, one game each.' : step,
  );
  if (steps.length === 0) return null;
  return (
    <View style={styles.menu}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`How it works. ${GIST[format] ?? ''}`}
        onPress={() => setOpen((o) => !o)} style={({ pressed }) => [styles.howHead, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <Text variant="label">How it works</Text>
          {!open && (
            <Text variant="small" muted numberOfLines={1}>
              {GIST[format]}
            </Text>
          )}
        </View>
        {open ? (
          <ChevronUp size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
        ) : (
          <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
        )}
      </Pressable>
      {open &&
        steps.map((step, i) => (
          <View key={step} style={styles.howRow} accessible accessibilityLabel={`${i + 1}. ${step}`}>
            <Text fixed style={styles.step}>
              {i + 1}
            </Text>
            <Text style={styles.flex}>{step}</Text>
          </View>
        ))}
      {open && children && <View style={styles.howMore}>{children}</View>}
    </View>
  );
}

/** One option in the ⋮ menu: icon, title, one line under it. */
function MenuRow({ icon: Icon, title, summary, onPress, danger, divider, disabled, busy }: {
  icon: LucideIcon;
  title: string;
  summary: string;
  onPress: () => void;
  danger?: boolean;
  divider?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const tint = danger ? colors.danger : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${summary}`} accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.menuRow, divider && styles.divider, (disabled || busy) && styles.dim, pressed && styles.pressed]}>
      <IconPlate icon={Icon} color={tint} />
      <View style={styles.flex}>
        <Text color={danger ? colors.danger : undefined}>{busy ? 'Working…' : title}</Text>
        <Text variant="small" muted numberOfLines={1}>
          {summary}
        </Text>
      </View>
    </Pressable>
  );
}

function Actions({
  tournament: t,
  leagueId,
  myId,
  isMember,
  isAdmin,
  onStart,
  starting,
}: {
  tournament: Tournament;
  leagueId: number;
  myId: number | null;
  isMember: boolean;
  isAdmin: boolean;
  onStart: () => void;
  starting: boolean;
}) {
  const toast = useToast();
  const act = useTournamentAction(leagueId);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const joined = myId !== null && t.entries.some((e) => e.userId === myId);

  const run = async (key: string, fn: () => Promise<string | null>, done?: string) => {
    setBusy(key);
    setError(null);
    const message = await fn();
    setBusy(null);
    if (message) setError(message);
    else if (done) toast.show({ message: done });
  };

  // A Challenge is between the two of them: nobody joins it or starts it by hand.
  if (t.format === 'challenge') return null;
  const buttons: ReactNode[] = [];
  if (isMember && entriesOpen(t) && myId !== null && myId === t.defenderUserId) {
    buttons.push(
      <Text key="defend" muted>
        You hold this title, so you're in. Defend it.
      </Text>,
    );
  } else if (isMember && entriesOpen(t)) {
    buttons.push(
      <Button key="join" title={joined ? 'Leave' : 'Join'} kind={joined ? 'quiet' : 'primary'} busy={busy === 'join'}
        onPress={() => run('join', () => act(t.id, joined ? 'leave' : 'join'))} />,
    );
  }

  // No entry deadline (user decision 2026-12-17): the admin starts it when everyone's in.
  if (isAdmin && t.status === 'announced') {
    buttons.push(
      <Button key="start" title='Start' disabled={t.entries.length < 2} busy={starting}
        onPress={onStart} />,
    );
  }

  return (
    <View style={styles.actions}>
      {buttons}


      {error && <Text color={colors.danger}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, minHeight: space.touch },
  barTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: 0.4, color: colors.text },
  content: { paddingHorizontal: space.edge, paddingTop: space.md, gap: space.section },
  hero: { gap: space.xs, paddingHorizontal: space.edge, paddingBottom: space.md, transformOrigin: 'left bottom' },
  fade: { position: 'absolute', left: 0, right: 0, top: '100%', height: FADE_H },
  tabsBar: { paddingHorizontal: space.edge, paddingVertical: space.sm, backgroundColor: colors.bg },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 54, color: colors.text, letterSpacing: 0.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: space.xs, padding: space.xs, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: radius.control },
  tabOn: { backgroundColor: colors.surfaceRaised },
  nextCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  step: { width: 18, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
  actions: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  menu: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  dim: { opacity: 0.5 },
  howHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  howRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.lg, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  howMore: { paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  page: { alignSelf: 'center', gap: space.section },
  topWide: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginLeft: -10 },
  titleWide: { fontFamily: fonts.display, fontSize: 68, lineHeight: 64, paddingTop: 4, color: colors.text, letterSpacing: 0.5 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  stack: { gap: space.section },
  confirm: { gap: space.sm, padding: space.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
