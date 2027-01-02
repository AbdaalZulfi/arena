import { tournamentStory, type StoryMatch } from '@arena/shared';
import { useMemo } from 'react';

import { useCardFeed, useCards } from '@/src/core/cards/api';
import { copyOf, type CardFace } from '@/src/core/cards/PowerCard';
import { HILL_WINS, ladderOf, useTournament, wonBy, type Tournament } from '@/src/core/tournaments/api';
import { asStats } from '@/src/games/mlbb/asStats';
import { useMlbbBootstrap, useSeasonMatches, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { Film, type Shot } from '@/src/games/mlbb/season/Film';
import { Away, Carry, Champion, FILM_ART, Final, Opening, PlayedCards, Road, type RoadStop } from '@/src/games/mlbb/tournaments/recapShots';
import { ThroneShare } from '@/src/games/mlbb/tournaments/ThroneShare';

interface Props {
  leagueId: number;
  tournamentId: number;
  userId: number;
  onClose: () => void;
}

type Hero = MlbbBootstrap['heroes'][number];

/** A card played in the tournament. */
export interface Played {
  id: number;
  userId: number;
  card: CardFace;
  stopped: boolean;
}

/** Everything the tournament recap says, for one of its players. */
export interface TournamentView {
  tournament: Tournament;
  /** Its matches (among others): its own season's, and the current one's. */
  matches: StoryMatch[];
  nameOf: (userId: number | null | undefined) => string;
  heroOf: (id: number | null | undefined) => Hero | undefined;
  roleColor: (role: string) => string | null;
  /** Cards played in it, oldest first. */
  cards: Played[];
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * The tournament recap (redone 2027-01-02 as a film, `season/Film`): what it was played for, your road up, the
 * hero that carried you, the game that got away, the cards, the final, and the champion on the throne, which is also the picture to share. Opens
 * once for its players when it finishes; the recap button on a finished tournament opens it again.
 */
export function TournamentRecap({ leagueId, tournamentId, userId, onClose }: Props) {
  const { view, loading } = useTournamentRecap(leagueId, tournamentId);
  const shots = useMemo<Shot[] | null>(() => (view ? shotsOf(view, userId) : null), [view, userId]);
  return <Film shots={shots} loading={loading} failed="Couldn't load the tournament." onClose={onClose} />;
}

function useTournamentRecap(leagueId: number, tournamentId: number) {
  const boot = useMlbbBootstrap(leagueId);
  const one = useTournament(leagueId, tournamentId);
  const t = one.data ?? null;
  // A tournament counts in its own season, or the current one when its season closed halfway through it.
  const season = useSeasonMatches(leagueId, boot.data, t?.seasonId ?? null);
  const feed = useCardFeed(leagueId, tournamentId);
  const deck = useCards(leagueId).data;

  const view = useMemo<TournamentView | null>(() => {
    const data = boot.data;
    if (!data || !t || t.status !== 'finished' || !season.matches || feed.isPending) return null;
    const pool = new Map([...asStats(season.matches), ...asStats(data.matches)].map((m) => [m.id, m]));
    const nameOf = (id: number | null | undefined) => data.core.members.find((m) => m.userId === id)?.name ?? 'A player';
    return {
      tournament: t,
      matches: [...pool.values()],
      nameOf,
      heroOf: (id) => (id == null ? undefined : data.heroes.find((h) => h.id === id)),
      roleColor: (role) => data.roles.find((r) => r.name === role)?.color ?? null,
      cards: [...(feed.data ?? [])].reverse().flatMap((p) => {
        const card = deck?.find((c) => c.key === p.key);
        return card ? [{ id: p.id, userId: p.userId, card: copyOf(card, p.rarity), stopped: p.state !== 'applied' }] : [];
      }),
    };
  }, [boot.data, t, season.matches, feed.isPending, feed.data, deck]);

  return {
    view,
    loading: !view && (boot.isPending || one.isPending || season.loading || feed.isPending) && !boot.isError && !one.isError && !season.failed,
  };
}

/** The shots, from one player's side; one with nothing to show is left out. */
function shotsOf(view: TournamentView, userId: number): Shot[] {
  const { tournament: t, nameOf, heroOf, roleColor, cards } = view;
  const { final, road, carry, gotAway } = tournamentStory(t, view.matches, userId);
  const champ = t.championUserId ?? null;
  const mine = champ === userId;
  const person = (id: number) => ({ id, name: nameOf(id) });
  const shots: Shot[] = [];
  const score = final ? `${Math.max(final.series.wins1, final.series.wins2)}–${Math.min(final.series.wins1, final.series.wins2)}` : '';

  const players = t.entries.map((e) => person(e.userId));
  shots.push({
    key: 'opening', art: FILM_ART[t.format] ?? FILM_ART.challenge, label: `${t.title}. ${players.map((p) => p.name).join(', ')}`,
    view: (stage) => <Opening stage={stage} title={t.title} players={players} />,
  });

  const stops = stopsOf(view, userId, road);
  const yourFinal = !!final && road.some((r) => r.seriesId === final.series.id);
  if (stops.length > 1 || (stops.length === 1 && !yourFinal)) {
    const last = road[road.length - 1]!;
    shots.push({
      key: 'road', art: FILM_ART.road, dim: 0.42, heading: 'Your road', label: `Your road. ${stops.map((r) => `${r.name}, ${r.score}`).join('. ')}`,
      line: mine ? (road.every((r) => r.won) ? 'Unbeaten' : 'All the way to the top') : yourFinal ? 'One match from the title' : last.won ? undefined : `Stopped by ${nameOf(last.opponentId)}`,
      view: (stage) => <Road stage={stage} stops={stops} />,
    });
  }

  const hero = heroOf(carry?.characterId);
  if (carry && hero) {
    const line = carry.picks === 1 ? 'One game, one win' : carry.wins === carry.picks ? `${n(carry.wins, 'game', 'games')}, never lost` : `${n(carry.wins, 'win', 'wins')} in ${n(carry.picks, 'game', 'games')}`;
    shots.push({
      key: 'carry', art: FILM_ART.carry, heading: 'Carried by', label: `Carried by ${hero.name}. ${line}`, line,
      view: (stage) => <Carry stage={stage} hero={hero} roleColor={roleColor(hero.primaryRole)} />,
    });
  }

  // The game that got away: only a close one.
  const gap = gotAway ? gotAway.kills - gotAway.theirKills : 0;
  const lost = heroOf(gotAway?.hero);
  if (gotAway && lost && gap >= -5) {
    const line = gap > 0 ? 'More kills. Still lost.' : gap === 0 ? 'Level on kills. Still lost.' : gap === -1 ? 'One kill short' : `${-gap} kills short`;
    shots.push({
      key: 'away', art: FILM_ART.away, heading: 'The one that got away', label: `The one that got away. ${lost.name}, ${gotAway.kills}–${gotAway.theirKills} against ${nameOf(gotAway.opponentId)}. ${line}`, line,
      view: (stage) => <Away stage={stage} hero={lost} roleColor={roleColor(lost.primaryRole)} score={`${gotAway.kills}–${gotAway.theirKills}`} against={nameOf(gotAway.opponentId)} />,
    });
  }

  if (cards.length > 0) {
    const yours = cards.filter((c) => c.userId === userId).length;
    shots.push({
      key: 'cards', art: FILM_ART.cards, heading: n(cards.length, 'card played', 'cards played'), label: cards.map((c) => `${nameOf(c.userId)}: ${c.card.name}`).join('. '),
      line: yours === 0 ? 'None of them yours' : yours === cards.length ? (yours === 1 ? 'And it was yours' : 'All of them yours') : `${yours} of them yours`,
      view: (stage) => <PlayedCards stage={stage} cards={cards.slice(-5)} nameOf={nameOf} />,
    });
  }

  if (final && champ !== null) {
    const s = final.series;
    const other = (s.player1Id === champ ? s.player2Id : s.player1Id)!;
    const ahead = s.headStart1 === s.headStart2 ? null : (s.headStart1 ?? 0) > (s.headStart2 ?? 0) ? s.player1Id : s.player2Id;
    const dropped = final.games.filter((m) => m.winnerId !== champ).length;
    shots.push({
      key: 'final', art: FILM_ART.final, full: true, heading: 'The final', label: `The final. ${nameOf(champ)} ${score} ${nameOf(other)}`,
      view: (stage) => <Final stage={stage} score={score} winner={person(champ)} loser={person(other)} />,
      line: ahead != null ? `${nameOf(ahead)} started ${Math.max(s.headStart1 ?? 0, s.headStart2 ?? 0)}–0 up` : final.games.length < 2 ? undefined : dropped === 0 ? 'Not one game dropped' : final.games.length >= 3 ? 'It went the distance' : undefined,
    });
  }

  if (champ !== null) {
    const how = t.defenderUserId && t.defenderUserId === champ ? 'Defended it' : t.defenderUserId ? `Took it from ${nameOf(t.defenderUserId)}` : t.format === 'king_of_the_hill' ? `${HILL_WINS} wins as king` : final ? 'First to hold it' : wonBy(t, nameOf);
    shots.push({
      key: 'champion', art: FILM_ART.champion, label: `${nameOf(champ)} won ${t.title}. ${how}`,
      view: (stage) => <Champion stage={stage} person={person(champ)} title={t.title} how={how} yours={mine} />,
      action: () => <ThroneShare person={person(champ)} title={t.title} how={how} />,
    });
  }
  return shots;
}

/**
 * Your matches as stops on the way up, at most six. A table played before a knockout (a group stage, the
 * Climb's qualifier) is one stop; King of the Hill is as king and as challenger; the Climb's ladder and Bounty
 * are one for each opponent.
 */
function stopsOf({ tournament: t, nameOf }: TournamentView, userId: number, road: ReturnType<typeof tournamentStory>['road']): RoadStop[] {
  const TABLES = new Set(['qualifier', 'group', 'round_robin', 'joust', 'hill', 'ladder', 'bounty']);
  const hillGames = t.format === 'king_of_the_hill';
  const knockout = hillGames || !!ladderOf(t) || t.format === 'bounty' || road.some((r) => !TABLES.has(r.stage));
  const byOpponent = (stage: string) => stage === 'ladder' || stage === 'bounty';
  const stops: RoadStop[] = [];
  const tables = new Map<string, { at: number; wins: number; losses: number }>();
  for (const r of road) {
    if (!knockout || !TABLES.has(r.stage)) {
      stops.push({ key: String(r.seriesId), name: nameOf(r.opponentId), face: r.opponentId, faceName: nameOf(r.opponentId), score: `${r.wins}–${r.losses}`, won: r.won });
      continue;
    }
    const asKing = t.series.find((s) => s.id === r.seriesId)?.player1Id === userId;
    const name = byOpponent(r.stage) ? nameOf(r.opponentId) : r.stage === 'hill' ? (asKing ? 'As king' : 'As challenger') : r.stage === 'group' ? 'Group stage' : hillGames ? 'First round' : 'Qualifier';
    const tally = tables.get(name) ?? { at: stops.push({ key: name, name, face: byOpponent(r.stage) ? r.opponentId : userId, faceName: byOpponent(r.stage) ? name : nameOf(userId), score: '', won: false }) - 1, wins: 0, losses: 0 };
    const wins = tally.wins + (r.won ? 1 : 0), losses = tally.losses + (r.won ? 0 : 1);
    tables.set(name, { at: tally.at, wins, losses });
    stops[tally.at] = { ...stops[tally.at]!, score: `${wins}–${losses}`, won: wins >= losses };
  }
  // The last six: how it ended matters most.
  return stops.slice(-6);
}
