# Phase 3: Power cards held and won Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The 20-card deck exists; a tournament can put its title's card on the line; the champion wins it; everyone can browse the cards and who holds them. No playing yet (phase 4).

**Architecture:** Core `cards` package: the deck seeded per game from `seed/<game>/cards.csv` (`CardPoolSync`, like titles), `card_holds` per league, `tournaments.card_on_line`. Announce draws the line (held → always; unheld → by rarity); `TournamentEngine.award` hands the card over. The app draws the card itself (react-native-svg, the canvas design) for the library, the card sheet and "On the line".

**Tech Stack:** Spring Boot 4.2, Flyway V21, JdbcClient; Expo, react-native-svg, @gorhom/bottom-sheet.

**Spec:** `docs/superpowers/specs/2026-12-17-title-power-cards-design.md` section 4 (deck table, "How cards are won", "Screens"); canvas https://claude.ai/artifact/FLqp8jDBxJZ2gxFwtXHXbe (Deck, Power card, Library, Reading one card, How cards are won).

## Global Constraints

- Odds for a card nobody holds: Common 1 in 2, Rare 1 in 3, Epic 1 in 4, Legendary 1 in 6, Challenge 1 in 10 (injected `RandomGenerator`).
- A card held by an active member is always on the line when its title is drawn; a holder who is no longer an active member loses it (hold ends) and it counts as unheld.
- **Nobody knows anyone else's cards (owner, 2026-12-17):** the public deck has no holders; your own come from `GET /v1/me/cards?leagueId=` (signed in). So a card's holder is not entered automatically (it would give them away): if they don't play, the champion takes the card.
- Winner: the champion; a champion without a login → the runner-up (the other entrant with a login who won the most games in the tournament; ties: the latest win). Nobody with a login: nobody gets it.
- No limit on cards held.
- At release, a card whose title is held now (held since before the deck existed) goes to that title's holder (Abdaal: Rampage).
- One card design at every size: the app scales the 250 × 350 card. Rarity shows only in the art (plain, sheen, sheen and sparkles, holo foil and sparkles); the kind tiny grey top right; the title a tiny grey footer.
- Copy: one line per item; no chips; details in bottom sheets.

## Review Focus

- A league where the title is drawn but the card's holder left: the card is unheld, drawn by odds, and the leaver is not entered.
- A tournament cancelled with a card on the line: nobody gets it, the holder keeps it.
- A champion who already holds that card (defended): nothing changes, no new hold row.
- Restarts: `CardPoolSync` runs every start; the release grant must happen once, never again for later title holders.
- A deck edit in the CSV (a renamed title, a new card): synced without losing holds.

---

### Task 1: The deck and holdings

**Files:** V21 `cards_and_holds.sql`; `seed/mlbb/cards.csv`; `games/GameDefinition.java` (`@ApiNullable String seedCards`), `games/mlbb.json`; create `cards/{CardPoolSync,CardService,CardController,CardDtos}.java`. Test: `cards/CardsIntegrationTest.java`.

**Interfaces:**
- Produces: tables `cards(id, game_id, key, name, kind, rarity smallint 1–4, title_id, description, cooldown, created_at)`, `card_holds(id, league_id, card_id, user_id, tournament_id null, since, until null)` (one open hold per league and card), `tournaments.card_on_line bigint null`; `GET /v1/leagues/{leagueId}/cards` → `List<CardDto(id, key, name, kind, rarity: "common"|"rare"|"epic"|"legendary", titleId, title, description, cooldown, holderUserId?, since?, wonInTournamentId?)>`.
- `CardService.holder(leagueId, cardId): Optional<Long>`, `cardOfTitle(gameId, titleId): Optional<Card>`.

- [ ] V21; CSV (20 rows from the spec's deck table: key, name, kind, rarity, title, cooldown, description in plain words as on the canvas).
- [ ] Failing test `theDeckIsSeededAndListedWithHolders`: 20 cards, Rampage → Maniac Monarch, rarities as the table; a fresh league holds none.
- [ ] `releaseGrantGivesHeldTitlesTheirCardOnce`: a title held since before the deck → its holder holds the card after a sync; a hold that starts after → no grant on the next sync.
- [ ] Implement; run; commit "Power cards: the deck and who holds what".

### Task 2: On the line, and won

**Files:** `TournamentService.announceAs` (draw + auto-entry), leave check, `TournamentEngine.award`, `TournamentPushes.announced`, `TournamentDtos.TournamentDto` (`@ApiNullable CardRefDto cardOnLine(id, key, name, kind)`). Test: `cards/CardsOnTheLineIntegrationTest.java`.

- [ ] Failing tests: `anUnheldCardComesUpByItsRarityAndAHeldOneAlways`; `theChampionWinsTheCard` (hold moves, the old one ends); `aChampionWithoutALoginPassesItToTheRunnerUp`; `cancelledMeansTheHolderKeepsIt`; `aHolderWhoLeftTheLeagueLosesIt`.
- [ ] Implement; announced push adds " On the line: {card}." ; run tournament + push tests; commit "Cards on the line: held ones always, the rest by rarity; the champion wins them".

### Task 3: The card in the app

**Files:** create `apps/mobile/src/core/cards/{PowerCard,emblems,api}.tsx`.

- [ ] `PowerCard({ card, width })`: the canvas design at 250 × 350 scaled to `width` (one design): gradient edge in the kind colour, name + tiny grey kind, art panel (dots + glow, the emblem; sheen/sparkles/holo by rarity), description, tiny grey "♛ title" footer. `CardBack({ width })`.
- [ ] `emblems.tsx`: the 20 emblems from `build2.js` as react-native-svg.
- [ ] `useCards(leagueId)` hook. tsc strict clean. Commit "The power card, drawn in the app".

### Task 4: Library, card sheet, on the line

**Files:** `apps/mobile/app/cards.tsx`, `src/core/cards/CardsScreen.tsx`, `CardSheet.tsx`; the profile (a "Power cards" row); `TournamentScreen.tsx` and Events `OpenCard` ("On the line" with a small card).

- [ ] Library (every card, never owners): cards by kind (Luck, Rival, Role, Guard; count), two per row on phones; tap → sheet: the card big and one plain sentence on how to get it (its title; how often it comes up). **My power cards** in Settings: only your own, fanned, each with where you won it.
- [ ] "On the line: {card}" with the card small on the tournament page and the Events card when `cardOnLine` is set; tapping opens the card sheet.
- [ ] Look at it on the local web app; tsc, CI-style checks, web export; commit.

### Task 5: Plan, ship

- [ ] PLAN.md (3.9 cards, 8.7 library); `./mvnw -q verify`; back up the live DB; PR; merge when green; verify V21, 20 cards, Abdaal holds Rampage. OTA only (no native change).
