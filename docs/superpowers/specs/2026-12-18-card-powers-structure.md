# Power cards: one class per card

Status: approved by the owner 2026-12-18 ("I like the concept… later on adding more would make sense").

## Why

Adding a card touched six places: the card list, three key lists and a per-card branch in core
`CardPlays`, a 19-case switch in `MlbbCardEffects`, Peek and Taunt by name in `TournamentHeroes`, and
special cases in the app (Recharge, Challenge, Steal/Copycat, Call the role; Challenge's finish and
odds). The owner wants a proper structure where a new power is a simple addition.

## Goal

A new card is: **one row in `seed/<game>/cards.csv`, one class, one emblem drawing.** Nothing else
names it. Behaviour stays exactly as shipped (the integration tests are the safety net).

## Approaches

1. **One class per card behind a contract, its traits in code** (chosen). Interfaces by when a card is
   played; shallow base classes where cards share logic (Steal/Sabotage/Copycat, Reroll/Clutch,
   Fourth/Rampage, Call/Veto). Spring collects them into a registry.
2. Fully data-driven: cards composed from primitives in the CSV. Rejected: Redo, Mirror, Challenge do
   things no primitive set covers; a mini-language is harder to change than a class.
3. Tidy the switch. Rejected: still many places per card.

## The contract (core, `cards/power`)

- `CardPower`: `key()`, `gameId()` (null: every game), `timing()`.
- `GamePower` (played in a game, before you pick): `target()` (self or opponent: Ward stops it, Freeze
  answers it, it lands on them), `mirrorable()`, `choose()` (nothing, one of their hidden heroes, a
  role), `guards()` (Ward: stops the next card on you), `whyNot(GameContext)`, `apply(GameContext)` →
  the feed line, `countsFor(GameContext)` (Redo: the game it wipes).
- `AnswerPower` (only as an answer to a card on you): `answers(GamePower)`, `whyNot`, `answer(…)`.
- `OutsidePower` (from your cards, outside a game): `prompt()`, `whyNot`, `choices(…)`, `use(…)`.
- `CardPowers`: the registry, by game and key.
- `CardPlays`: the rules every card shares (you hold it, cooldown, one a game, before you pick, Ward,
  the undo snapshot, the record, the event and push). It never names a card.
- A test fails when a card in the list has no power, or a power has no card.

What the app needs (timing, target, choose, prompt) goes out with each card in the deck. Odds and
finish come from rarity: a fifth rarity, **ghost** (Challenge), 1 in 10, the ghost finish.

## Where cards live

- Core (`cards/powers`): Ward, Shield, Freeze, Mirror, Recharge, Challenge.
- MLBB (`games/mlbb/cards/powers`): Reroll, Clutch, Fourth card, Rampage, Second wind, Peek, Steal,
  Sabotage, Copycat, Swap, Taunt, Call the role, Veto, Redo. Cards that keep acting on the hands for
  the rest of the game (Peek, Taunt) also implement MLBB's `HandRule`.

## Endpoints

- In a game: unchanged (`…/series/{s}/cards`, `…/cards/{key}/play`, `…/card-plays/{id}/respond`).
- Outside a game, any card: `GET /v1/me/leagues/{l}/cards/{key}/choices`, `POST …/cards/{key}/use
  {choiceId}`. Replaces `/cards/recharge` and `/challenges`.
- Rematches are not a card: `GET /v1/me/leagues/{l}/rematches`, `POST …/rematches/{id}`.

## App

The collection asks for a choice by `choose`, not by card; My power cards offers "Use {card}" on any
outside card (its `prompt` and choices); finish and odds from rarity. A new card needs only its emblem.
