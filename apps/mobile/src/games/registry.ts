import type { ArenaClient, LeagueEvent } from '@arena/shared';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { Series, Tournament } from '@/src/core/tournaments/api';
import type { MatchRevealProps } from '@/src/core/tournaments/openMatch';

import { FaceOffScreen } from '@/src/games/mlbb/screens/FaceOffScreen';
import { HistoryScreen } from '@/src/games/mlbb/screens/HistoryScreen';
import { PlayScreen } from '@/src/games/mlbb/screens/PlayScreen';
import { useLiveSeries } from '@/src/games/mlbb/live';
import { applyLiveEvent } from '@/src/games/mlbb/liveCache';
import { StatsScreen } from '@/src/games/mlbb/screens/StatsScreen';
import { ProfileAvatar, ProfileHero } from '@/src/games/mlbb/faces';
import { SeasonPoster, SeasonPosterPreview } from '@/src/games/mlbb/season/SeasonPoster';
import { SeasonRecap } from '@/src/games/mlbb/season/SeasonRecap';
import { TournamentRecap } from '@/src/games/mlbb/tournaments/TournamentRecap';
import { BanPicker } from '@/src/games/mlbb/tournaments/BanPicker';
import { saveBans, useSeriesPicks } from '@/src/games/mlbb/tournaments/api';
import { MatchReveal } from '@/src/games/mlbb/tournaments/MatchReveal';
import { ArtStyleRow } from '@/src/games/mlbb/settings/ArtStyleRow';
import { Guide } from '@/src/games/mlbb/guide/Guide';
import { mlbbEventKeys } from '@/src/games/mlbb/events';
import { forgetArt } from '@/src/games/mlbb/heroes/useArt';
import { PickForSheet } from '@/src/games/mlbb/tournaments/PickForSheet';
import { stepNote, TournamentPanel } from '@/src/games/mlbb/tournaments/TournamentPanel';
import { LiveBar, LiveIcon } from '@/src/games/mlbb/LiveBar';
import { PlayedGames, PlayedMatchSheet } from '@/src/games/mlbb/tournaments/PlayedMatch';
import { PlayerInk } from '@/src/games/mlbb/tournaments/PlayerInk';
import { SeriesPanel } from '@/src/games/mlbb/tournaments/SeriesPanel';

export interface ModuleScreenProps {
  leagueId: number;
}

/** Route params for a module's match-entry screen, as strings (from the URL). */
export interface FaceOffProps extends ModuleScreenProps {
  params: Record<string, string | undefined>;
}

/** A game module's screens (PLAN.md 1.1). The core shell picks them by the league's gameId. */
export interface GameModuleScreens {
  Play: ComponentType<ModuleScreenProps>;
  Stats: ComponentType<ModuleScreenProps>;
  History: ComponentType<ModuleScreenProps>;
  /** Where a drawn match is played and saved (MLBB: Face-off). */
  FaceOff: ComponentType<FaceOffProps>;
  /** The game's own guide, a page over Play at /guide/... (MLBB: heroes, items and emblems, PLAN.md 8.9). `path` is what follows /guide. */
  Guide?: ComponentType<ModuleScreenProps & { path: string[]; params: Record<string, string | undefined> }>;
  /** Drops what the module keeps on the device for a signed-in user, on sign-out (MLBB: the paintings). */
  forget?: () => void;
  /** What a league event changes in the module's cached data ('*': everything of that league). */
  eventKeys?: (kind: string, leagueId: number) => QueryKey[];
  /**
   * Every league event as it arrives, before anything is refetched: for events that carry the change
   * itself, which the module puts straight into what it holds (MLBB: the matches being played).
   */
  onEvent?: (event: LeagueEvent, leagueId: number, queryClient: QueryClient) => void;
  /**
   * What's being played or picked right now, as cards floated over the whole app (core/shell/LiveNow):
   * a corner of a big screen, across the bottom of a phone above its tabs.
   */
  LiveBar?: ComponentType<{ leagueId: number }>;
  /** In the header (core/shell/Header) while those cards are put away and something is on: an icon that brings them back. */
  LiveIcon?: ComponentType<{ leagueId: number; color?: string }>;
  /** The module's own rows in Settings › Admin (MLBB: ink over the paintings). */
  AdminRows?: ComponentType<{ leagueId: number; divider?: boolean }>;
  /** The way into a match, played over the app while the match screen opens under it (MLBB: the smoke). */
  MatchReveal?: ComponentType<MatchRevealProps>;
  /** A player's season once it's over, page by page; shown once when they next open the app (core/season). */
  SeasonRecap?: ComponentType<{ leagueId: number; seasonId: number; userId: number; onClose: () => void }>;
  /** A finished tournament, page by page, for one of its players; shown once when it ends (core/season). */
  TournamentRecap?: ComponentType<{ leagueId: number; tournamentId: number; userId: number; onClose: () => void }>;
  /** A player's season as a poster to share: this one, or the last while this one has hardly begun. */
  SeasonPoster?: ComponentType<{ leagueId: number; userId: number; onClose: () => void }>;
  /** That poster small, width wide, on the Recaps page (it opens /poster to share). */
  PosterPreview?: ComponentType<{ leagueId: number; userId: number; width: number }>;
  /** A player's avatar on the profile card and sheet (MLBB: their hero face). */
  ProfileAvatar?: ComponentType<{ leagueId: number; userId: number; name: string; size: number }>;
  /** A player's face printed in ink, filling a width × height box (MLBB: their hero in halftone): the Events card on wide screens. */
  PlayerInk?: ComponentType<{ leagueId: number; userId: number; width: number; height: number; ink: string; fadeSides?: number; style?: StyleProp<ViewStyle> }>;
  /** The top of the profile sheet: the big face (MLBB: tap to pick any hero), name, the season at a glance. */
  ProfileHero?: ComponentType<{ leagueId: number; userId: number; name: string; subtitle: string }>;
  /** Extra choices on the new-tournament page (MLBB: banned heroes), saved after it's announced. */
  tournamentSetup?: {
    Picker: ComponentType<{ leagueId: number; value: number[]; onChange: (ids: number[]) => void }>;
    save: (client: ArenaClient, leagueId: number, tournamentId: number, value: number[]) => Promise<string | null>;
  };
  /** The module's part of a tournament page (MLBB: how heroes work and the banned heroes). */
  TournamentPanel?: ComponentType<{ leagueId: number; tournament: Tournament; myId: number | null }>;
  /**
   * A step each player takes before a tournament match can be played (MLBB: the blind hero pick).
   * useReady: per series, whether each side has done it (booleans only). verb: the button ("Pick").
   * done: the word for a side that has ("picked"). Done in the tournament's Rounds (tournamentSeries).
   */
  /**
   * The module's parts of the Rounds tab (MLBB: the blind pick). Panel: the bottom of a Your turn card
   * (pick your hero, your hero once locked in, or Play). Heroes: a played match's two heroes.
   * Details: the sheet a played match opens (MLBB: who played what, the kills, win rates).
   */
  tournamentSeries?: {
    Panel: ComponentType<{ leagueId: number; series: Series; myId: number; opponentName: string; onPlay: () => void }>;
    Details?: ComponentType<{ leagueId: number; tournament: Tournament; series: Series; onClose: () => void }>;
    /** A played match game by game, in the Played history: a card for each game (MLBB: its role, heroes, kills, winner). */
    Games?: ComponentType<{ leagueId: number; tournament: Tournament; series: Series }>;
    /** What playing from a step of The Climb is like, in two words (MLBB: "2 heroes"). */
    stepNote?: (step: number) => string;
    /** The series being played right now (a hook), to mark them on the bracket. */
    useLive?: (leagueId: number) => number[];
    /** The admin's sheet for someone else's match that isn't ready: do the step for a player without a login. */
    ReadyFor?: ComponentType<{ leagueId: number; series: Series; onClose: () => void }>;
  };
  tournamentReadiness?: {
    useReady: (leagueId: number, tournamentId: number | null) => Record<number, [boolean, boolean]> | undefined;
    verb: string;
    done: string;
    /** The step as a big button's label ("Pick your hero"); the Events card on wide screens. */
    call?: string;
  };
}

export const gameModules: Record<string, GameModuleScreens> = {
  mlbb: { AdminRows: ArtStyleRow, LiveBar, LiveIcon, eventKeys: mlbbEventKeys, onEvent: applyLiveEvent, forget: forgetArt, Guide, Play: PlayScreen, Stats: StatsScreen, History: HistoryScreen, FaceOff: FaceOffScreen, MatchReveal, SeasonRecap, TournamentRecap, SeasonPoster,
    PosterPreview: SeasonPosterPreview,
    ProfileAvatar,
    ProfileHero,
    PlayerInk,
    tournamentSetup: { Picker: BanPicker, save: saveBans },
    TournamentPanel,
    tournamentReadiness: { useReady: useSeriesPicks, verb: 'Pick', done: 'picked', call: 'Pick your hero' },
    tournamentSeries: { Panel: SeriesPanel, Details: PlayedMatchSheet, Games: PlayedGames, useLive: useLiveSeries, stepNote, ReadyFor: PickForSheet },
  },
};
