# Phase 4: Playing power cards in tournament games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In a live tournament game, a player plays one of their cards before they pick their hero; it acts at once, lands on the opponent's phone, can be answered (Freeze, Mirror), and shows in the tournament's feed. Every card but Challenge (phase 5).

**Architecture:** Core `cards.CardPlays` owns the rules (holds, cooldowns, one card per game, the moment, Ward, responses, the feed, pushes) and records `card_plays`; the MLBB module implements `CardEffects` (hands, picks, roles, Redo) and shows Peek and Taunt in the hand. Effects on the other player are undoable from a snapshot of the game's hands, picks and role (Freeze, Mirror).

**Spec:** `docs/superpowers/specs/2026-12-17-title-power-cards-design.md` (deck table, "When cards are played", "Rules the reviewer asked about"); canvas boards "Swipe through your cards", "It lands on Rauf", "Rauf responds", "Everyone else sees it".

## Global Constraints

- The moment: while you haven't picked your hero for the game being played (live tournament, series not decided, both players seated). Once you've picked, no card. Recharge only outside a game; Shield only before game 1 of a best-of match in a tournament where you are the defender; Redo only before a game that follows one you lost in that best-of match; Clutch only in a final (the Climb's last rung, a grand final, a decider).
- One card per player per game (a response counts as that game's card). Cooldowns per holder and card: tournament, season, week (7 days), final (once per final match), title fight (once per tournament); a Recharge on a card ignores its plays before it.
- Cards on the opponent (answerable): Peek, Steal, Sabotage, Copycat, Swap, Taunt, Call the role, Veto. Freeze answers all of them; Mirror the six that aren't role cards (it undoes the card and plays it back at the one who played it). Ward: the next of these played on you this game fails (recorded as blocked; the card is spent).
- Steal, Copycat and Sabotage only touch heroes the opponent hasn't picked; a change to their hand or the role clears their pick (they pick again) without saying which hero it was.
- Taunt: the one who played it can't pick until the other has, then sees their hero.
- Nobody else sees your cards; a played card is public (feed, push to the one it hit).

## Review Focus

- Both players racing: a card played on someone who picks in the same second: if their pick lands first the card is refused (they're locked in); never a card on a locked player.
- Freeze after the attacker already picked a stolen hero: the attacker's pick is cleared when the hero goes back.
- Redo on a game that decided the match: refused (the match is over); Redo leaves the replayed game's role, deals new hands.
- A card whose holder lost it between opening the collection and pressing Play: refused cleanly ("You don't hold that card any more").
- Swap when the opponent has no hand yet (never looked): both hands are dealt first, then swapped.

---

### Task 1: Rules and recording (core)

**Files:** V22 `card_plays.sql`; `cards/{CardPlays,CardPlayController,CardEffects,CardPlayDtos}.java`; `tournaments/TournamentEngine.java` (`isFinal(series)`, `redrawRole`, public `view` use). Test: `cards/CardPlaysIntegrationTest.java` (with a stub-free MLBB run).

**Interfaces:**
- Table `card_plays(id, league_id, card_id, user_id, target_user_id, tournament_id, series_id, game, effect text, state text: applied|blocked|cancelled, response_to, target_card_id, summary text, snapshot text, played_at)`.
- `CardEffects` (game module): `boolean lockedIn(seriesId, userId, game)`, `String snapshot(seriesId, game)`, `void restore(seriesId, game, String)`, `String apply(String effect, PlayContext ctx)` (returns the line the other player reads), `int unpicked(seriesId, userId, game)`.
- `GET /v1/leagues/{l}/series/{s}/cards` → `SeriesCardsDto(game, mine: [CardStateDto(cardId, key, ready, reason?)], myPlay?, incoming?: IncomingDto(playId, cardId, key, name, byUserId, summary, answerable: [key]), opponentUnpicked, roles: [String])`; `POST /v1/leagues/{l}/series/{s}/cards/{key}` body `{position?, role?, heroId?}` → `PlayResultDto(summary)`; `POST /v1/leagues/{l}/cards/plays/{playId}/respond` body `{key}`; `POST /v1/leagues/{l}/cards/recharge` body `{cardId}`; `GET /v1/leagues/{l}/tournaments/{t}/card-plays` (public feed).

### Task 2: Effects (MLBB)

**Files:** `games/mlbb/cards/MlbbCardEffects.java`; `TournamentHeroes` (hand: extra heroes, Peek's view, Taunt's wait and view; `HandDto` gains `opponentHeroIds`, `opponentPickId`, `waitForOpponent`).

- [ ] Tests per card in `CardPlaysIntegrationTest`: Reroll new three; Fourth card 4; Rampage 5; Second wind adds a played hero; Peek shows their three; Steal moves one (theirs 2, mine 4) and clears their pick only if it was that hero's… (never: only unpicked); Copycat copies; Sabotage strikes; Swap trades and unlocks; Call the role / Veto change the role, re-deal, unlock both; Taunt makes the player wait then shows the pick; Ward blocks the next; Freeze undoes Steal (and clears the stealer's pick of it); Mirror bounces Steal; Shield adds a head start; Redo wipes the lost game; Clutch only in a final; Recharge resets a cooldown; one card per game; cooldown per tournament; no card after picking.

### Task 3: The app

**Files:** `apps/mobile/src/core/cards/{CardCollection,CardLanding,cardsApi}.tsx`; `games/mlbb/tournaments/SeriesPanel.tsx` (cards button, Peek/Taunt lines in the hand sheet, the landing), `TournamentScreen` (Cards played feed), `CardsScreen` (Recharge from My power cards).

- [ ] Collection: your cards fanned, the front one full size, swipe or tap; "Play {card}" or why not ("Used this tournament", "Only in a final", "Pick first? No: before you pick"); Steal/Copycat ask which of their backs; Call the role asks the role.
- [ ] Landing: when a card hits you, full screen "{name} played" + the card + its line; Respond (your collection, answerable lit, the rest dark "Can't answer {card}") or Let it go.
- [ ] Feed on the tournament page; Recharge on My power cards.
- [ ] tsc, CI checks, web export, try it locally with two players.

### Task 4: Ship (PLAN.md 3.9 and 8.7; backup; PR; merge; verify).
