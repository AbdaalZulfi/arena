import { headToHead, heroRecords, rankHand } from '@arena/shared';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter } from 'expo-router';
import { ArrowLeftRight, ChessKnight, ChevronLeft, Dices, Eye, ListOrdered, Minus, Play, Plus, Save } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import { useLaunched } from '@/src/core/shell/launched';
import { useStage } from '@/src/core/shell/Stage';
import { kv } from '@/src/core/storage/kv';
import { Worn } from '@/src/core/tags/Worn';
import { useAllMatches, useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerPanel } from '@/src/games/mlbb/heroes/HeroPickerPanel';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { useCardActions, useCards, useSeriesCards, useWatch } from '@/src/core/cards/api';
import { MatchCardPlays } from '@/src/core/cards/CardFeed';
import { CardChoiceSheet } from '@/src/core/cards/CardChoiceSheet';
import { Choosing, MatchCards, OpponentChoosing } from '@/src/core/cards/MatchCards';
import { canCharge, gameOn, seriesLabel, useAtMatch, useCharge, useTournaments } from '@/src/core/tournaments/api';
import { useFaceOffHeroes, useHand, usePickHero } from '@/src/games/mlbb/tournaments/api';
import { SpellIcon, SpellRule } from '@/src/games/mlbb/spells/SpellIcon';
import { HandRankSheet, HeroTabsSheet } from '@/src/games/mlbb/guide/MatchSheets';
import { useGuide } from '@/src/games/mlbb/guide/useGuide';
import { CardReveal } from '@/src/games/mlbb/tournaments/CardReveal';
import { HandFan, fanHeight, type FanCard } from '@/src/games/mlbb/tournaments/HandFan';
import { DIAGONAL, RoleSlice, useMatchLayout } from '@/src/games/mlbb/screens/MatchPoster';
import { HeroArt } from '@/src/games/mlbb/HeroArt';
import { FACE_AT, matchArtInk } from '@/src/games/mlbb/heroes/useArt';
import { HeroInk } from '@/src/games/mlbb/HeroInk';
import { useLayout } from '@/src/theme/layout';
import { seriesKeys } from '@/src/games/mlbb/events';
import { useLiveMatches } from '@/src/games/mlbb/live';
import { liveKey, type LiveMatch } from '@/src/games/mlbb/liveCache';
import { useLiveScore } from '@/src/games/mlbb/useLiveScore';
import { addMatchToCache, newKey, removeMatchFromCache, saveQueue, sendMatch } from '@/src/games/mlbb/saves';
import type { FaceOffProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, space, themeName, onFill } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import { asStats } from '@/src/games/mlbb/asStats';
import { useToast } from '@/src/ui/Toast';

type Hero = MlbbBootstrap['heroes'][number];
type Side = 'left' | 'right';

const UNDO_MS = 10_000;
const NO_HEROES: Record<Side, Hero | null> = { left: null, right: null };

/** MLBB Face-off (PLAN.md 8.2): the match as a fight poster, two halves, then Save match. */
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
        action={{ label: 'Back to the dice', onPress: () => router.replace('/') }}
      />
    );
  const seriesId = params.series ? Number(params.series) : null;
  return <FaceOff leagueId={leagueId} boot={boot.data} roleParam={params.role} leftId={left.userId} rightId={right.userId} seriesId={seriesId} />;
}

interface FaceOffInnerProps {
  leagueId: number;
  boot: MlbbBootstrap;
  /** The role the match was opened with; a tournament match follows its series (a card can change it). */
  roleParam: string;
  leftId: number;
  rightId: number;
  /** A tournament series this match plays (PLAN.md 3.9), from the tournament page or Events. */
  seriesId: number | null;
}

function FaceOff({ leagueId, boot, roleParam, leftId, rightId, seriesId }: FaceOffInnerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const roleColorOf = (hero: Hero) => boot.roles.find((r) => r.name === hero.primaryRole)?.color;
  const { width, height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { session, me } = useSession();
  const picker = useRef<BottomSheetModal>(null);
  const key = useRef<string>(newKey()); // one Idempotency-Key per match: retries never duplicate
  // A match off the dice that is already up (opened from Playing now, or the page reloaded): its heroes
  // are the ones it's being played with, on whichever phone they were picked.
  const heroesOf = (on: LiveMatch): Record<Side, Hero | null> => {
    const hero = (id: number) => boot.heroes.find((h) => h.id === id) ?? null;
    return on.player1Id === leftId ? { left: hero(on.character1Id), right: hero(on.character2Id) } : { left: hero(on.character2Id), right: hero(on.character1Id) };
  };
  const [resumed] = useState(() => {
    if (seriesId !== null) return null;
    const on = (queryClient.getQueryData<LiveMatch[]>(liveKey(leagueId)) ?? []).find(
      (m) => m.seriesId == null && m.role === roleParam && ((m.player1Id === leftId && m.player2Id === rightId) || (m.player1Id === rightId && m.player2Id === leftId)),
    );
    return on ? heroesOf(on) : null;
  });
  // The heroes picked here, for a match that isn't a tournament's (those play the picks from each hand).
  const [picks, setPicks] = useState<Record<Side, Hero | null>>(resumed ?? NO_HEROES);
  const [picking, setPicking] = useState<Side>('left');
  const reopenFor = useRef<Side | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // A tournament match (PLAN.md 3.9): each side picks from their own hand; locked heroes come filled in.
  const tournamentHeroes = useFaceOffHeroes(leagueId, seriesId);
  // Only what the server has said since this page opened: what the phone remembers of this match can be
  // the game before's (owner report 2026-12-19: game two opened on game one's heroes, with Start).
  const faceOff = tournamentHeroes.isFetchedAfterMount ? tournamentHeroes.data : undefined;
  const tournaments = useTournaments(seriesId !== null ? leagueId : null);
  const tournament = seriesId !== null ? tournaments.data?.find((t) => t.series.some((x) => x.id === seriesId)) : undefined;
  const series = tournament?.series.find((x) => x.id === seriesId);
  const roleName = (seriesId !== null ? series?.role : null) ?? roleParam;
  // Picked blind, here (owner 2026-12-18: the pick, the cards and the fight are all on this page, no sheet
  // and no other screen); the other hero shows once both are in.
  const revealed = faceOff?.hero1 != null && faceOff?.hero2 != null;
  const playing = me != null && !!series && (series.player1Id === me.id || series.player2Id === me.id) && tournament?.status === 'live';
  const pickingHero = seriesId !== null && playing && !!faceOff && !revealed;
  // Both in while you're here: the two cards turn over and grow into the fight (CardReveal).
  const stage = useStage();
  const launched = useLaunched();
  const reduce = useReducedMotion();
  // Your hand for this game, only yours: tap one and it stands in your half; Lock in at the bottom.
  // The Joust: while your Charge can still be called, it comes first. Asking for your heroes is seeing them, so
  // they're only asked for once you've charged or said you want to see them.
  const [looked, setLooked] = useState<boolean>(false);
  const charging = playing && !looked && canCharge(tournament!, series!, me!.id);
  const callCharge = useCharge(leagueId);
  const hand = useHand(leagueId, seriesId, me?.id ?? null, playing && !charging);
  const sawHand = looked && !!hand.data?.hand;
  useEffect(() => {
    // From here it's too late to charge, on every page that offers it.
    if (sawHand) void queryClient.invalidateQueries({ queryKey: ['tournaments', leagueId] });
  }, [sawHand, queryClient, leagueId]);
  const mySide: Side = me?.id === rightId ? 'right' : 'left';
  const opponentId = mySide === 'left' ? rightId : leftId;
  // The admin plays someone without a login: their hand stays hidden, and Arena picks one of it for them.
  const askOpponent = me?.role === 'ADMIN' && hand.data?.hand?.opponentPicked === false;
  const opponentHand = useHand(leagueId, seriesId, opponentId, playing && askOpponent);
  const pickHero = usePickHero(leagueId);
  // A card of yours waiting for their answer: no locking in until they answer or let it go.
  const myCards = useSeriesCards(leagueId, seriesId, playing).data;
  const myCard = myCards?.myPlay ?? null;
  // You have your match open: everyone sees it's being played (not one that's already decided).
  useAtMatch(leagueId, seriesId, playing && series?.winnerId == null);
  // Someone else's match (owner 2026-12-19): the same page to watch, with nothing on it to press. Who's at
  // it, who has locked in, each card as it's played, then both heroes once both are in. Never a hand.
  const watching = seriesId !== null && !!series && !playing && tournament?.status === 'live';
  // Counting the kills and saving stay with the two players and the admin.
  const readOnly = watching && me?.role !== 'ADMIN';
  // The match itself is the server's, the same on every screen (owner 2026-12-19): Start, each kill and
  // the winner mark are asked of it and come back to everyone on the match, whoever tapped. Heroes are
  // locked with Start (every screen size); then a tap on a hero's card counts a kill.
  const score = useLiveScore({
    leagueId,
    seriesId,
    role: roleName,
    leftId,
    rightId,
    max: boot.core.game.definition.score.max,
    canScore: !!me && !readOnly,
    // Over, and not from here. A tournament match goes on to its next game on this page; a match off the
    // roll is done.
    onGone: () => {
      if (seriesId !== null) return;
      toast.show({ message: 'This match ended on another phone.' });
      leave();
    },
  });
  const { started, kills, winner } = score;
  const watch = useWatch(leagueId, seriesId, watching).data;
  const watchPick = watching && !!faceOff && !revealed;
  const pickedBy = (id: number) => !!faceOff && (id === faceOff.player1Id ? faceOff.picked1 : faceOff.picked2);
  const here = (id: number) => watch?.here.includes(id) ?? false;
  const liveNow = useLiveMatches(leagueId).find((l) => seriesId !== null && l.match.seriesId === seriesId);
  // The rules cards put on this game inside the game itself, for both players and anyone watching.
  const rules = (playing ? myCards?.rules : watch?.rules) ?? [];
  const awaiting = myCard?.state === 'pending';
  // Through, and it asks you to choose (one of their heroes, a role): its own sheet, opened from here too.
  const choosing = myCard?.state === 'choosing';
  const choiceCard = useCards(choosing ? leagueId : null).data?.find((c) => c.id === (myCard?.choiceCardId ?? myCard?.cardId));
  const choosingCard = choiceCard?.name ?? 'card';
  // It asks for one of their heroes: their hand comes in face down and you point at a card of it, here.
  const pointing = choosing && choiceCard?.play.choose === 'their_hero';
  const cardActions = useCardActions(leagueId);
  const [target, setTarget] = useState<number | null>(null);
  const choiceSheet = useRef<BottomSheetModal>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  // The guide inside the match (owner 2026-12-27): your hand ranked, and a hero's details by holding it.
  const { guide } = useGuide(leagueId);
  const allMatches = useAllMatches(leagueId, boot);
  const rankSheet = useRef<BottomSheetModal>(null);
  const heroSheet = useRef<BottomSheetModal>(null);
  const [held, setHeld] = useState<{ heroId: number; buyerId: number | null; mine: boolean } | null>(null);
  const [pickBusy, setPickBusy] = useState<boolean>(false);
  // Whose hand the fan shows: yours (0), or theirs (1) while a power card has opened it (Peek, or one that has you
  // point at a hero of theirs). Theirs comes in by itself; the button top right goes between the two.
  const [side, setSide] = useState<0 | 1>(0);
  const peeked = (hand.data?.hand?.opponentHeroIds.length ?? 0) > 0;
  const view: 0 | 1 = peeked || pointing ? side : 0;
  useEffect(() => {
    setTarget(null);
    setSide(0);
    if (!peeked && !pointing) return;
    const t = setTimeout(() => setSide(1), 350);
    return () => clearTimeout(t);
  }, [peeked, pointing]);
  // The game this page was on was saved from the other phone (or wiped by a Redo) while it was up: Start
  // and the count belonged to that game, so the page goes back to the pick for the one on now.
  const game = faceOff?.game ?? null;
  const gameSeen = useRef<number | null>(null);
  useEffect(() => {
    if (game === null) return;
    if (gameSeen.current !== null && gameSeen.current !== game) {
      score.reset();
      setChosen(null);
      setError(null);
      key.current = newKey();
    }
    gameSeen.current = game;
    // Only when the match moves on to another game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);
  // The hand is dealt the first time a game is opened, and only then (owner 2027-01-01): after that it is
  // simply there. Remembered on this device, per game; a game you've already picked for isn't dealt.
  const dealtKey = pickingHero && game !== null && hand.data?.hand ? `hand-dealt:${me?.id}:${seriesId}:${game}` : null;
  const deal = useMemo(() => dealtKey !== null && kv.getString(dealtKey) === null && hand.data?.hand?.pickedHeroId == null,
    // Settled as the game opens, not when a hero is picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dealtKey]);
  useEffect(() => {
    if (dealtKey !== null) kv.set(dealtKey, '1');
  }, [dealtKey]);
  const sawPick = useRef<boolean>(false);
  const [parted, setParted] = useState<boolean>(true);
  useEffect(() => {
    if (pickingHero || watchPick) sawPick.current = true;
  }, [pickingHero, watchPick]);
  useEffect(() => {
    if (!revealed || !sawPick.current || seriesId === null) return;
    sawPick.current = false;
    if (reduce || !heroes.left || !heroes.right) return;
    setParted(false);
    const shown = stage.show(
      <CardReveal left={heroes.left} right={heroes.right} colorOf={roleColorOf} roleFill={roleFill(roleName, boot.roles.find((r) => r.name === roleName)?.color)} onCovered={() => setParted(true)} onDone={stage.clear} />,
    );
    if (!shown) setParted(true);
    // Only when both heroes come in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed]);
  // A tournament match plays the two picked for the game that's on, read from the server each time and
  // never kept here: nothing on this page changes them, and the next game can't start on this one's.
  const fixedHeroes = seriesId !== null;
  // A match off the dice that is up plays the heroes the server has for it (another phone may have
  // changed one); a change made here shows at once while it's on its way.
  const upHeroes = !fixedHeroes && score.live && !score.busy ? score.live : null;
  const upKey = upHeroes ? `${upHeroes.player1Id}:${upHeroes.character1Id}:${upHeroes.character2Id}` : null;
  useEffect(() => {
    if (upHeroes) setPicks(heroesOf(upHeroes));
    // Only when the match's heroes change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upKey]);
  const heroes = useMemo<Record<Side, Hero | null>>(() => {
    if (!fixedHeroes) return upHeroes ? heroesOf(upHeroes) : picks;
    if (faceOff?.hero1 == null || faceOff.hero2 == null) return NO_HEROES;
    const of = (playerId: number) => boot.heroes.find((h) => h.id === (playerId === faceOff.player1Id ? faceOff.hero1 : faceOff.hero2)) ?? null;
    return { left: of(leftId), right: of(rightId) };
    // heroesOf reads the same heroes and sides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixedHeroes, picks, upKey, faceOff, boot.heroes, leftId, rightId]);

  const matches = asStats(boot.matches);
  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  const ids: Record<Side, number> = { left: leftId, right: rightId };
  const h2h = headToHead(matches, leftId, rightId);
  const nextNo = Math.max(0, ...boot.matches.map((m) => m.matchNo)) + 1;
  const role = boot.roles.find((r) => r.name === roleName);
  const roleFillColor = roleFill(roleName, role?.color);
  const gameNow = series ? gameOn(series) : null;
  const posterStage = tournament && series ? [seriesLabel(tournament, series), gameNow ? `Game ${gameNow.game}` : null, roleName].filter(Boolean).join(' · ') : null;
  const ready = !!heroes.left && !!heroes.right && !!winner;

  // One way everywhere (user decision 2026-12-12): pick heroes, Start, tap a card for a kill (hold to
  // take one back), tap a name to crown the winner, save from the middle. Small windows (narrow plates,
  // or a short pop-up / split screen) only drop the record line and shrink the portrait.
  const { compact } = useMatchLayout();
  const { wide, desktop } = useLayout();
  const [box, setBox] = useState<{ width: number; height: number; y: number }>({ width: 0, height: 0, y: 0 });
  // Tablets and desktops: the picker opens inside the half it's for (PLAN.md 8.2).
  const [panel, setPanel] = useState<Side | null>(null);
  const addKill = (side: Side, delta: 1 | -1) => {
    if (readOnly) return;
    score.addKill(side, delta);
    if (delta > 0) Haptics.selectionAsync().catch(() => undefined);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  /** Start, or a hero changed after it: the match is up for everyone, with these heroes. */
  const goLive = (h: Record<Side, Hero | null>) => {
    if (!h.left || !h.right) return;
    score.start(h.left.id, h.right.id);
  };
  const start = () => goLive(heroes);

  const openPicker = (side: Side) => {
    if (fixedHeroes) return;
    setPicking(side);
    if (wide) setPanel(side);
    else picker.current?.present();
  };

  const onPick = (hero: Hero) => {
    const next = { ...heroes, [picking]: hero };
    setPicks(next);
    if (started) goLive(next);
    const other: Side = picking === 'left' ? 'right' : 'left';
    // PLAN.md 8.3: reopen for the other player once this sheet has closed (big screens: move to their half).
    if (wide) {
      setPanel(next[other] ? null : other);
      if (!next[other]) setPicking(other);
      return;
    }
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
      score.saved();
      addMatchToCache(queryClient, leagueId, match);
      queryClient.invalidateQueries({ queryKey: ['mlbb', 'bootstrap', leagueId] });
      if (seriesId !== null) {
        // The match moves on to its next game: its heroes, hands and picks are that game's from here.
        for (const queryKey of [['tournaments', leagueId], ...seriesKeys(leagueId)]) void queryClient.invalidateQueries({ queryKey });
      }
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

  // The pick, on this page: your hand under the fight, the one you tap standing in your half.
  const pickStage = pickingHero || (playing && revealed && !parted);
  const myHand = pickStage && !charging ? (hand.data?.hand ?? null) : null;
  const heroOf = (id: number | null | undefined) => boot.heroes.find((h) => h.id === id) ?? null;
  const handHeroes = (myHand?.heroIds ?? []).map(heroOf).filter((h): h is Hero => !!h);
  const locked = heroOf(myHand?.pickedHeroId);
  const choice = handHeroes.find((h) => h.id === (chosen ?? myHand?.pickedHeroId)) ?? null;
  // Power cards: Peek shows their hand, Taunt makes you wait for their pick and then shows it.
  const theirHand = (myHand?.opponentHeroIds ?? []).map(heroOf).filter((h): h is Hero => !!h);
  const theirPick = heroOf(myHand?.opponentPickId);
  const theyPicked = !!myHand?.opponentPicked;
  const mustWait = !!myHand?.waitForOpponent;
  const blind = !!locked && askOpponent && opponentHand.data?.code === 'OPPONENT_HAND';
  const shown: Record<Side, Hero | null> = !pickStage ? heroes : mySide === 'left' ? { left: choice, right: theirPick } : { left: theirPick, right: choice };
  const iPlay = me?.id === leftId || me?.id === rightId;
  /**
   * A hero's details. From a half with both heroes in sight, the Fight tab is the other side's build against
   * this one: yours when you hold their half; nothing when you hold your own. From the hand there is no other hero yet.
   */
  const openHero = (hero: Hero, side?: Side) => {
    const other = side ? shown[side === 'left' ? 'right' : 'left'] : null;
    const own = iPlay && side === mySide;
    setHeld({ heroId: hero.id, buyerId: other && !own ? other.id : null, mine: iPlay && !!side && side !== mySide });
    Haptics.selectionAsync().catch(() => undefined);
    heroSheet.current?.present();
  };
  // Best first by the league's own 1v1 record, all seasons; the game's ranked rate where a hero has none here.
  const records = useMemo(() => heroRecords(allMatches.matches ?? boot.matches), [allMatches.matches, boot.matches]);
  const handRates = rankHand(handHeroes.map((h) => h.id), records, (id) => guide?.entry(id)?.winRate ?? null);
  // The fan: small cards, since the match above them is what the page is about.
  const fanW = Math.min(width, 620);
  const fanCard = Math.round(Math.min(width * 0.235, height * 0.145, 140));
  const copied = myHand?.copiedHeroIds ?? [];
  const mineFan: FanCard[] = [
    ...handHeroes.map((hero) => ({ key: `h${hero.id}`, hero, copied: copied.includes(hero.id), horse: hero.id === myHand?.horseHeroId })),
    // Heroes a card took out of your hand: still in sight, faded, with what happened to them (owner 2026-12-18).
    ...(myHand?.taken ?? []).flatMap((t) => {
      const hero = handHeroes.some((h) => h.id === t.heroId) ? null : heroOf(t.heroId);
      return hero ? [{ key: `h${hero.id}`, hero, gone: t.by === 'sabotage' || t.by === 'gauntlet' ? 'thrown' as const : 'taken' as const }] : [];
    }),
  ];
  // Pointed at blind, also after a Peek: face down, in the server's own order.
  const theirsFan: FanCard[] = pointing
    ? Array.from({ length: myCards?.opponentUnpicked ?? 0 }, (_, n) => ({ key: `down${n}`, hero: null }))
    : theirHand.map((hero) => ({ key: `h${hero.id}`, hero }));
  const lockIn = async () => {
    if (!choice || seriesId === null || !me) return;
    setPickBusy(true);
    const e = await pickHero(seriesId, choice.id, me.id);
    setPickBusy(false);
    setError(e);
    if (!e) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };
  const charge = async () => {
    if (!tournament || seriesId === null) return;
    setPickBusy(true);
    const e = await callCharge(tournament.id, seriesId);
    setPickBusy(false);
    setError(e);
    if (!e) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };
  const point = async () => {
    if (!myCard || target === null) return;
    setPickBusy(true);
    setError(null);
    try {
      await cardActions.choose({ playId: myCard.playId, position: target + 1, role: null, option: null });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPickBusy(false);
    }
  };
  const pickBlind = async () => {
    if (seriesId === null) return;
    setPickBusy(true);
    setError(await pickHero(seriesId, null, opponentId));
    setPickBusy(false);
  };

  // One short line under the title (user decision: concise, never two lines).
  const status = seriesId !== null && tournamentHeroes.isError
    ? (tournamentHeroes.error as Error).message
    : watchPick
    ? pickedBy(leftId) !== pickedBy(rightId) ? `Waiting for ${nameOf(pickedBy(leftId) ? rightId : leftId)}.` : here(leftId) || here(rightId) ? 'Picking heroes.' : "Nobody's here yet."
    : readOnly
    ? !liveNow ? 'Both in.' : liveNow.minutes === 0 ? 'Playing now.' : `Playing now, ${liveNow.minutes} min.`
    : pickStage && charging
    ? 'Charge, or see your heroes first.'
    : pickStage
    ? awaiting ? `Waiting for ${nameOf(opponentId)}'s answer.` : pointing ? `Pick one of ${nameOf(opponentId)}'s heroes.` : choosing ? `Choose for your ${choosingCard}.` : mustWait ? `${nameOf(opponentId)} picks first.` : !locked ? 'Pick your hero.' : theyPicked ? 'Both in.' : `Waiting for ${nameOf(opponentId)}.`
    : !heroes.left || !heroes.right
    ? 'Pick both heroes.'
    : !started
      ? compact
        ? 'Tap ▶ to start.'
        : 'Tap Start when ready.'
      : !winner
        ? 'Tap a hero per kill, a name to win.'
        : 'Ready to save.';

  // The Joust: who put a Charge on this game. Under the VS, or on the line at the bottom where there's no room for it.
  const chargedBy = series?.chargedBy == null ? null : series.chargedBy === me?.id ? 'You' : nameOf(series.chargedBy);
  const tight = box.height < 380;

  // Someone else's match, opened too early: its page says who has picked.
  // A match you were watching is over: its tournament has the result.
  if (readOnly && series?.winnerId != null && tournament) return <Redirect href={`/tournaments/${tournament.id}`} />;
  if (seriesId !== null && !revealed && !pickStage && !watchPick && faceOff && tournament) return <Redirect href={`/tournaments/${tournament.id}`} />;
  // The tournament is gone (cancelled or deleted since the link was made): say so instead of waiting.
  const gone = seriesId !== null && !revealed && !!faceOff && !!tournaments.data && (!tournament || tournament.status === 'cancelled');
  if (gone) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.bar}>
          <IconButton icon={ChevronLeft} label="Back" onPress={leave} />
        </View>
        <StateView title="This match isn't on any more" message="Its tournament was cancelled." />
      </View>
    );
  }
  if (seriesId !== null && !revealed && !pickStage && !watchPick) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.bar}>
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

  // The fight poster (PLAN.md 8.2, 2026-12-17): two halves, each a hero in ink with the player's name on
  // top; after Start the kill count stands in front, and the whole half is the button.
  const nameSize = desktop ? 68 : wide ? 52 : compact ? 28 : 38;
  const hw = box.width / 2;
  const nameBlock = nameSize + 22;
  const printSize = Math.round(Math.max(0, Math.min(box.height - nameBlock * 0.6, hw * (wide ? 1.45 : 2.9))));
  // The role's diagonal (RoleSlice: from 64% of the width at the top of the window to 36% at its
  // bottom), in the stage's own coordinates: each hero is cut along it (user request 2026-12-17).
  const lineX = (y: number) => width * DIAGONAL.top - width * (DIAGONAL.top - DIAGONAL.bottom) * ((y + box.y) / Math.max(1, height));
  // Each painting has its face at FACE_AT (owner 2027-01-01): that point goes in the middle of its half, as wide as
  // the half is at the face's height.
  const midX = lineX(nameBlock * 0.55 + printSize * FACE_AT.y);
  const printAt: Record<Side, { left: number; top: number }> = {
    left: { left: midX / 2 - printSize / 2, top: nameBlock * 0.55 },
    right: { left: (midX + box.width) / 2 - printSize / 2, top: nameBlock * 0.55 },
  };
  const clipFor = (side: Side) => {
    const { left: px, top: py } = printAt[side];
    const pts = side === 'left'
      ? [[0, 0], [lineX(0), 0], [lineX(box.height), box.height], [0, box.height]]
      : [[lineX(0), 0], [box.width, 0], [box.width, box.height], [lineX(box.height), box.height]];
    return pts.map(([x, y]) => `${Math.round(x! - px)},${Math.round(y! - py)}`).join(' ');
  };
  // "Choose hero" set as big as the half allows (Bebas is about 0.4 of its size per letter).
  const emptySize = Math.round(Math.max(36, Math.min((hw - space.lg * 2) / (wide ? 2.5 : 2.9), box.height * 0.16, 96)));
  const killSize = Math.round(Math.max(64, Math.min(desktop ? 300 : wide ? 240 : 190, box.height * 0.36)));
  const inkFor = (side: Side) => (!started ? colors.text : winner === side ? colors.winnerEdge : colors.textMuted);
  // The heroes' own colours come through the ink (user request 2026-12-17); the winner stays pure gold.
  const tintFor = (side: Side) => (!started ? 0.5 : winner === side ? 0 : 0.3);
  // The paintings come with their ink printed on (user pick "C", 2026-12-17): dark dots on the light
  // page, light ones on the dark; the admin can drop the ink for the whole league ("D", Settings › Admin).
  const artInk = matchArtInk(boot.artStyle);
  const RoleIcon = roleIcon(role?.icon);
  // The title as big as its line allows (Bebas is about 0.42 of its size per letter), then two lines.
  const words = tournament ? tournament.title : `Match ${nextNo}`;
  const titleSize = Math.round(Math.max(30, Math.min(desktop ? 84 : wide ? 64 : 46, (Math.min(box.width, 760) - space.lg * 2) / (words.length * 0.42))));

  const half = (side: Side) => {
    const id = ids[side];
    const hero = shown[side];
    const right = side === 'right';
    const isWinner = winner === side;
    const lost = winner !== null && !isWinner;
    const tone = isWinner ? colors.winner : lost ? colors.textMuted : colors.text;
    return (
      <View key={side} style={styles.half}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          started
            ? `${nameOf(id)}: ${kills[side]} kills${readOnly ? '' : '. Tap for one more, hold to take one back'}`
            : hero
              ? `${nameOf(id)}'s hero: ${hero.name}${fixedHeroes ? '' : '. Change hero'}`
              : watchPick
                ? `${nameOf(id)}: ${pickedBy(id) ? 'locked in' : here(id) ? 'picking' : 'not here'}`
                : `Choose ${nameOf(id)}'s hero`
        }
        onPress={started ? () => addKill(side, 1) : fixedHeroes || readOnly ? undefined : () => openPicker(side)}
        // Before the game a hero in sight can be held for its details, by anyone looking; everything else is the players'.
        disabled={started ? readOnly : !(hero && guide) && (readOnly || fixedHeroes)}
        onLongPress={started ? () => addKill(side, -1) : hero && guide ? () => openHero(hero, side) : undefined}
        delayLongPress={350}
        style={({ pressed }) => [styles.hit, pressed && styles.halfPressed]}>
        {!hero && panel !== side && (
          // Under the VS in the middle, so the two never touch.
          <View style={[styles.empty, { paddingTop: box.height * (wide ? 0.08 : 0.3) }]} pointerEvents="none">
            {/* The whole half is the button (user decision 2026-12-17): just the words, big. */}
            <Text fixed style={[styles.emptyText, { fontSize: emptySize, lineHeight: Math.round(emptySize * 0.92) }]}>
              {watchPick ? (pickedBy(id) ? 'Locked\nin' : here(id) ? 'Picking' : 'Not\nhere') : !pickStage ? 'Choose\nhero' : side === mySide ? (charging ? 'Charge?' : 'Your\npick') : theyPicked ? 'Locked\nin' : 'Not\nyet'}
            </Text>
          </View>
        )}
      </Pressable>

        <View pointerEvents="box-none" style={[styles.who, right && styles.end]}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: isWinner }}
            accessibilityLabel={`${nameOf(id)} won`}
            accessibilityHint="Tap to pick the winner"
            disabled={readOnly || watchPick}
            onPress={() => score.setWinner(isWinner ? null : side)}
            hitSlop={8}>
            <Worn userId={id} size={Math.round(nameSize * 0.8)}>
              <Text fixed numberOfLines={1} style={[styles.name, { fontSize: nameSize, lineHeight: Math.round(nameSize * 1.02) }]} color={tone}>
                {isWinner ? '♛ ' : ''}
                {nameOf(id)}
              </Text>
            </Worn>
          </Pressable>
        </View>

        {panel === side && (
          <HeroPickerPanel
            heroes={boot.heroes}
            roles={boot.roles}
            roundRole={roleName}
            playerName={nameOf(id)}
            selectedId={hero?.id ?? null}
            onPick={onPick}
            onClose={() => setPanel(null)}
          />
        )}
        {panel !== side && (
        <View pointerEvents="box-none" style={[styles.low, right && styles.end]}>
          {started ? (
            <>
              {hero &&
                (fixedHeroes ? (
                  <Text variant="label" numberOfLines={1} style={[styles.bold, styles.lit]}>
                    {hero.name}
                  </Text>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${nameOf(id)}'s hero: ${hero.name}. Change hero`} onPress={() => openPicker(side)} hitSlop={6}>
                    <Text variant="label" numberOfLines={1} style={[styles.bold, styles.lit]}>
                      {hero.name}
                    </Text>
                  </Pressable>
                ))}
              <View pointerEvents="box-none" style={[styles.killRow, right && styles.killRowEnd]}>
                <Text pointerEvents="none" fixed style={[styles.kills, { fontSize: killSize, lineHeight: Math.round(killSize * 0.84) }]} color={tone}>
                  {kills[side]}
                </Text>
                {wide && !readOnly && (
                  <View style={styles.steps}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`One more kill for ${nameOf(id)}`} onPress={() => addKill(side, 1)} style={({ pressed }) => [styles.step, pressed && styles.halfPressed]}>
                      <Plus size={iconSize.lg} strokeWidth={iconStroke} color={colors.text} />
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`One kill less for ${nameOf(id)}`} onPress={() => addKill(side, -1)} style={({ pressed }) => [styles.step, pressed && styles.halfPressed]}>
                      <Minus size={iconSize.lg} strokeWidth={iconStroke} color={colors.text} />
                    </Pressable>
                  </View>
                )}
              </View>
            </>
          ) : hero ? (
            <>
              <Text pointerEvents="none" fixed numberOfLines={1} style={[styles.heroName, compact && styles.heroNameSmall]}>
                {hero.name}
              </Text>
              {!fixedHeroes && (
                <Text variant="small" muted style={styles.lit} pointerEvents="none">
                  Tap to change
                </Text>
              )}
            </>
          ) : pickStage && side !== mySide && seriesId !== null && !theyPicked ? (
            <OpponentChoosing leagueId={leagueId} seriesId={seriesId} fallback="" />
          ) : watchPick && watch?.choosing.includes(id) ? (
            <Choosing backs={1} label="Choosing a card" />
          ) : null}
          {/* A spell card's rule for this player this game: at the bottom of their half, above the heroes, until the game is saved. */}
          <SpellRule rules={rules} userId={id} end={right} />
        </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* The round's role colour on the diagonal, as on the Rounds cards (user decision 2026-12-14). */}
      <RoleSlice fill={roleFillColor} width={width} height={height} opacity={0.24} />
      <View style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
        <IconButton icon={ChevronLeft} label="Back to the draw" onPress={leave} />
        {/* What round this is, up here (owner 2026-12-18): the middle keeps only what they play for and the VS. */}
        <View style={[styles.flex, styles.roleLine]}>
          <View style={[styles.roleBadge, { backgroundColor: roleFillColor }]}>
            <RoleIcon size={12} strokeWidth={2.25} color={onFill(roleFillColor)} />
          </View>
          <Text variant="label" numberOfLines={1} style={[styles.bold, styles.lit, styles.shrink]}>
            {posterStage ?? `${roleName} round`}
          </Text>
        </View>
        {/* Small windows: the action is a round button up here. Bigger screens: a full-width one at the bottom. */}
        {readOnly || watchPick ? (
          <View style={styles.headerAction} accessible accessibilityLabel="Watching">
            <Eye size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
          </View>
        ) : compact && heroes.left && heroes.right ? (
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
        ) : pickStage && (peeked || pointing) ? (
          // Only while a power card has their hand open (owner 2027-01-01: a button up here, not a tab over the hand).
          <IconButton icon={ArrowLeftRight} label={view ? `${nameOf(opponentId)}'s hand. Show your hand` : `Your hand. Show ${nameOf(opponentId)}'s hand`} onPress={() => setSide(view ? 0 : 1)} />
        ) : pickStage && handHeroes.length > 1 && !(theyPicked && !!locked) ? (
          <IconButton icon={ListOrdered} label="Rank my hand" onPress={() => rankSheet.current?.present()} />
        ) : (
          <View style={styles.headerAction} />
        )}
      </View>

      <View style={styles.halves} onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height, y: e.nativeEvent.layout.y })}>
        {box.width > 0 && printSize > 0 &&
          (['left', 'right'] as const).map((side) => {
            const hero = shown[side];
            if (!(hero?.hasPortrait || hero?.hasArt) || panel === side) return null;
            const lost = winner !== null && winner !== side;
            return (
              <View key={`ink-${side}`} pointerEvents="none" style={[styles.print, { width: printSize, height: printSize, ...printAt[side] }, lost && styles.lostPrint]}>
                {/* The hero's 500 px painting, faded at its edges (user decision 2026-12-17), with its ink
                    already printed on it by the server ("C"), or alone when the admin picks that ("D"): one
                    picture, no dots drawn on the phone. It fades in once it's there; nothing stands in for
                    it. A hero without a painting gets its face printed in ink. */}
                {hero.hasArt ? (
                  <HeroArt framed hero={hero} ink={artInk} width={printSize} height={printSize} centerY={0.5} hold={0.35} opacity={artInk ? 0.9 : 1} clip={clipFor(side)} style={StyleSheet.absoluteFill} />
                ) : (
                  <HeroInk
                    heroId={hero.id}
                    width={printSize}
                    height={printSize}
                    ink={inkFor(side)}
                    tint={tintFor(side)}
                    focusY={0.5}
                    fadeFrom={0.6}
                    fadeIn={0.16}
                    fadeSides={0.16}
                    cell={wide ? 5 : 3.8}
                    clip={clipFor(side)}
                    press
                  />
                )}
              </View>
            );
          })}
        {box.width > 0 && half('left')}
        {box.width > 0 && half('right')}
        {panel === null && (
        <View pointerEvents="none" style={styles.mid}>
          <View style={styles.group}>
          {/* A soft wash of the page behind the title and VS, fading out well inside its own edges, so they
              read on any painting on every device (no text shadow box). */}
          <Svg style={styles.scrim} width="100%" height="100%">
            <Defs>
              <RadialGradient id="posterScrim" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={colors.bg} stopOpacity={0.7} />
                <Stop offset="0.55" stopColor={colors.bg} stopOpacity={0.45} />
                <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#posterScrim)" />
          </Svg>
          {/* What's being played for, above the VS like a fight poster (user decision 2026-12-17: not in the header). */}
          <View style={[styles.poster, { width: Math.min(box.width - space.lg * 2, wide ? 760 : box.width) }]} accessible accessibilityLabel={tournament ? `${tournament.title}, Match ${nextNo}, ${posterStage ?? `${roleName} round`}` : `Match ${nextNo}, ${roleName} round`}>
            <Text fixed numberOfLines={2} style={[styles.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 0.96) }]}>
              {words}
            </Text>
          </View>
          <Text fixed style={[styles.vs, wide && styles.vsWide]} accessibilityLabel="versus">
            VS
          </Text>
          {seriesId === null ? (
            <Text variant="label" numeric style={[styles.bold, styles.lit]} accessibilityLabel={`Head to head ${h2h.aWins} to ${h2h.bWins}`}>
              {h2h.aWins}–{h2h.bWins}
            </Text>
          ) : gameNow && series ? (
            // A best-of match: the score of this match so far, left to right.
            <Text variant="label" numeric style={[styles.bold, styles.lit]} accessibilityLabel={`${gameNow.score} so far`}>
              {series.player1Id === leftId ? `${series.wins1}–${series.wins2}` : `${series.wins2}–${series.wins1}`}
            </Text>
          ) : chargedBy !== null && !tight ? (
            // The Joust: this game has a Charge on it, for everyone to see.
            <View style={styles.charged} accessible accessibilityLabel={`${chargedBy} charged. The winner takes a win from the loser`}>
              <View style={styles.chargedBy}>
                <ChessKnight size={18} strokeWidth={iconStroke} color={colors.text} />
                <Text fixed style={styles.chargedName}>{`${chargedBy} charged`}</Text>
              </View>
              <Text variant="small" style={styles.lit}>The winner takes a win</Text>
            </View>
          ) : null}
          </View>
        </View>
        )}
      </View>

      {/* Your hand as hero cards, a fan (owner 2027-01-01); theirs in its place while a power card has it open. */}
      {pickStage && handHeroes.length > 0 && (
        <View style={[styles.fan, { minHeight: fanHeight(fanCard) }]}>
          {/* Opened from a notification, the app is still under its launch animation: the deal waits until it's gone. */}
          {(launched || !deal) && <HandFan key={game ?? 0} mine={mineFan} theirs={theirsFan} side={view} width={fanW} cardW={fanCard} deal={deal}
            roleColorOf={roleColorOf}
            chosen={choice ? `h${choice.id}` : null} target={target === null ? null : `down${target}`}
            locked={theyPicked && !!locked}
            onChoose={(card) => setChosen(card.hero && card.hero.id !== choice?.id ? card.hero.id : null)}
            onTarget={pointing && !pickBusy ? (_, n) => setTarget(n === target ? null : n) : undefined}
            onHold={(hero) => {
              if (guide) openHero(hero);
            }} />}
        </View>
      )}

      {/* Watching: the cards of this game as they're played. Phones: where a player has their hand. Big
          screens: a small log fixed in the top right corner, under that player's name (owner 2026-12-19: under
          the match it "was fucking up the design"; "it's just logs"). */}
      {watching && !!faceOff && !!tournament && seriesId !== null && (
        wide ? (
          <View pointerEvents="box-none" style={[styles.cardLog, { top: insets.top + space.xs + 56 + Math.round(nameSize * 1.1) + space.lg }]}>
            <MatchCardPlays log leagueId={leagueId} tournamentId={tournament.id} seriesId={seriesId} game={faceOff.game} />
          </View>
        ) : (
          <View style={styles.hand}>
            <MatchCardPlays leagueId={leagueId} tournamentId={tournament.id} seriesId={seriesId} game={faceOff.game} />
          </View>
        )
      )}

      <View style={[styles.foot, { paddingBottom: insets.bottom + (compact ? space.sm : space.lg) }]}>
        {/* The next step, changing as you go (errors in red). */}
        <Text variant="label" numberOfLines={1} muted={!error} color={error ? colors.danger : undefined} style={styles.center} accessibilityLiveRegion="polite">
          {error ?? (chargedBy !== null && tight ? `${chargedBy} charged. ${status}` : status)}
        </Text>
        {pickStage && charging ? (
          // The Joust: your one Charge, called before your heroes are dealt.
          <View style={[styles.pickRow, wide && styles.footButton]}>
            <View style={styles.flex}><Button title="See heroes" kind="quiet" disabled={pickBusy} onPress={() => setLooked(true)} /></View>
            <View style={styles.flex}><Button title="Charge" busy={pickBusy} onPress={() => void charge()} /></View>
          </View>
        ) : pickStage && seriesId !== null ? (
          // Your power cards beside Lock in (owner 2026-12-18), as spin again sits beside Face-off.
          <View style={[styles.pickRow, wide && styles.footButton]}>
            {/* A Challenge is played without cards (owner 2026-12-18): no cards button in it. */}
            {tournament?.format !== 'challenge' && <MatchCards beside leagueId={leagueId} seriesId={seriesId} opponentName={nameOf(opponentId)} optionIcon={(spell) => <SpellIcon name={spell} size={26} />}
              ownHeroes={handHeroes.map((h) => ({ id: h.id, name: h.name }))} />}
            <View style={styles.flex}>
            {pointing ? (
              <Button title={choosingCard} busy={pickBusy} disabled={target === null} onPress={() => void point()} />
            ) : choosing ? (
              <Button title="Choose" onPress={() => choiceSheet.current?.present()} />
            ) : blind && choice?.id === locked?.id ? (
              <Button title="Pick for them" busy={pickBusy} onPress={() => void pickBlind()} />
            ) : (
              <Button title={locked && choice && choice.id !== locked.id ? 'Change' : locked ? 'Locked in' : 'Lock in'} busy={pickBusy}
                disabled={!choice || mustWait || awaiting || choice.id === locked?.id || (theyPicked && !!locked)} onPress={() => void lockIn()} />
            )}
            </View>
          </View>
        ) : !compact && !readOnly && !watchPick && (
          <View style={wide ? styles.footButton : undefined}>
            <Button
              title={started ? 'Save' : 'Start'}
              onPress={() => (started ? void save() : start())}
              disabled={started ? !ready : !heroes.left || !heroes.right}
              busy={saving}
            />
          </View>
        )}
      </View>

      <HandRankSheet
        ref={rankSheet}
        boot={boot}
        rates={handRates}
        onPick={(id) => {
          if (!(theyPicked && !!locked)) setChosen(id);
          rankSheet.current?.dismiss();
        }}
      />
      <HeroTabsSheet ref={heroSheet} guide={guide} heroId={held?.heroId ?? null} buyerId={held?.buyerId ?? null} mine={held?.mine ?? false} />
      {playing && seriesId !== null && <CardChoiceSheet ref={choiceSheet} leagueId={leagueId} seriesId={seriesId} optionIcon={(spell) => <SpellIcon name={spell} size={32} />} />}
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

/**
 * A soft glow of the page behind light text on a dark painting, so it stays readable: the dark theme only
 * (on the light page it lightened a block behind dark text), and not on Android, which cuts a text shadow
 * off at the text's box and drew hard rectangles (user report 2026-12-17). The title and VS also read off
 * the soft scrim behind them (styles.scrim) everywhere.
 */
const halo = (r: number) => (Platform.OS === 'android' || themeName === 'light' ? {} : { textShadowColor: colors.bg, textShadowRadius: r });

const styles = StyleSheet.create({
  hand: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  fan: { alignSelf: 'center', zIndex: 2 },
  shrink: { flexShrink: 1 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, zIndex: 3 },
  title: { fontFamily: fonts.display, color: colors.text, textAlign: 'center', letterSpacing: 0.5, ...halo(16) },
  roleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  roleBadge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  bold: { fontFamily: fonts.bold },
  headerAction: { width: space.touch, height: space.touch, borderRadius: space.touch / 2, alignItems: 'center', justifyContent: 'center' },
  headerActionOn: { backgroundColor: colors.accent },
  headerActionOff: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  halves: { flex: 1, flexDirection: 'row', marginTop: space.sm },
  half: { flex: 1, overflow: 'hidden', paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md },
  hit: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  halfPressed: { opacity: 0.88 },
  print: { position: 'absolute' },
  lostPrint: { opacity: 0.45 },
  empty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.md },
  emptyText: { fontFamily: fonts.display, color: colors.text, letterSpacing: 0.5, textAlign: 'center', ...halo(12) },
  who: { alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  name: { fontFamily: fonts.display, letterSpacing: 0.5, ...halo(14) },
  // Text standing on the ink keeps a soft halo of the page behind it.
  lit: { ...halo(6) },
  low: { marginTop: 'auto', alignItems: 'flex-start' },
  heroName: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.text, ...halo(14) },
  heroNameSmall: { fontSize: 22, lineHeight: 24 },
  killRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg },
  killRowEnd: { flexDirection: 'row-reverse' },
  kills: { fontFamily: fonts.display, letterSpacing: -4, paddingTop: 12, ...halo(20) },
  steps: { gap: space.sm, marginBottom: space.md },
  step: { width: 56, height: 56, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  group: { alignItems: 'center', gap: 2 },
  scrim: { position: 'absolute', top: -48, bottom: -48, left: -32, right: -32 },
  mid: { position: 'absolute', left: 0, right: 0, top: 0, bottom: '30%', alignItems: 'center', justifyContent: 'center', gap: 2 },
  poster: { alignItems: 'center', gap: 2, marginBottom: space.sm },
  // Leaned by turning the whole word, not with an italic: Android cuts a slanted letter off at the edge of
  // its own box (owner report 2026-12-19: the S of VS was cut on a tablet), and the display font has no italic.
  vs: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: colors.text, transform: [{ skewX: '-10deg' }], ...halo(18) },
  vsWide: { fontSize: 92, lineHeight: 98 },
  cardLog: { position: 'absolute', right: space.lg, width: 300, zIndex: 4 },
  foot: { paddingHorizontal: space.edge, paddingTop: space.sm, gap: space.sm, zIndex: 3 },
  footButton: { width: 340, alignSelf: 'center' },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
  flex: { flex: 1 },
  charged: { alignItems: 'center' },
  chargedBy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chargedName: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.4, color: colors.text },
});
