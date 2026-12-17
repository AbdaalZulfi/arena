# Power cards, monthly seasons, title fights, profile photos and recaps

Status: for the owner's approval, 2026-12-17. Replaces the earlier draft (seasons, themed titles, photos), whose themed titles were dropped. The look is on the canvas "Arena title powers" (https://claude.ai/artifact/FLqp8jDBxJZ2gxFwtXHXbe); the card images are in `docs/design/power-cards/`.

## Why

The league plays many short tournaments now (each announced a day after the last). The owner wants a reason to keep playing and to dethrone each other: **power cards** won in tournaments and played during tournament games, kept fair; **titles you can see** (a photo in a frame); a season that's a clear chapter (**one month**), with **guaranteed title fights**; and **recaps** that tell the story. Tournaments themselves stay as they are: fun comes from the per-game role variety (no themed tournaments).

## Goals, non-goals, anti-goals

Goals: everything below, on the Android app, the web app (iPhones, desktop) and, where possible, for players without a login.

Non-goals: currencies or a shop (owner decision: cards come only from tournaments); lore or lane-themed tournaments (dropped); cards in everyday matches in the first release (phase 5).

Anti-goals:
- A card that changes a result after the fact. Every card is played **before you lock in your hero**; nothing is declared during or after a match. (Redo, Shield and the like are *armed* beforehand and settle on the result.)
- Breaking blind picks: nobody sees the other's hero until both lock in (Peek shows a hand, never the pick).
- Snowballing: one card per player per game, cooldowns, three cards at most.
- Changing rules under a running tournament or season without the owner saying so.
- The winner stops being stored: it stays stored; a wiped game (Redo) is removed, not re-derived.

## Constraints

- Core never imports a game module (PLAN.md 1.1). Seasons, titles, tournaments, photos, frames and the card *holdings* are core; what a card does to heroes, hands and roles is MLBB (`games/mlbb/...`), behind an interface core defines.
- Flyway migration per change; `ddl-auto=validate`; `timestamptz`; injected `Clock`; every write records an event; admin-only endpoints `@PreAuthorize`.
- Releases go to `main` only when the owner says (memory: never ship without a go-ahead). Photos need a new Android build (owner accepted).
- Copy rules: one line per item, sentence case, no chips, no horizontal tabs, details in bottom sheets, primary button in a footer.

## 1. A season is one month

Seasons follow calendar months in the league's time zone (`REMINDERS_ZONE`, default Asia/Riyadh; rename `LEAGUE_ZONE`, old name as fallback). A season ends at midnight starting the 1st; one that starts in the second half of a month runs to the end of the next month (the existing "at least half" rule). Season 2 ends at the start of 1 February 2027 (9 hours earlier than now). `SeasonCycle`/`seasonCycle` stop driving season ends. Overtime while a tournament is live and the countdown band stay.

## 2. Title fights take turns with new titles

When a tournament is announced: if the last one (cancelled skipped) was for a new title and an active member holds a title, this one is a **title fight** (a held title comes back; its holder defends), else a **new title** (never played for; once all have been, any nobody holds). The title that comes back is the one longest without being on the line. About six tournaments a month gives three fights and three new titles. Replaces the 1-in-3 dice (`TitleDraw.COMEBACK_CHANCE`). The Events tab says "Next up: a title fight" or "a new title".

## 3. Titles

- Retire titles that don't make sense (game modes, items, 5v5 objectives, repeats, names with no meaning) with `titles.retired_at` (never drawn, still readable; never retire one held or played for: Maniac Monarch stays). Keep every title that carries a card (section 4) and the open ones from the earlier list (Seven Sins crowns, 1v1 names, feats, places). Exact list: section 4's card titles + the earlier "open" list; the builder writes the migration from that, and the owner can bring any back.
- Every kept title gets a **frame** (section 6).

## 4. Power cards

### The deck (22)

Each card belongs to one title. Kind (colour): Luck (amethyst), Rival (ruby), Role (emerald), Guard (sapphire). Rarity (Common, Rare, Epic, Legendary) shows only in the card's art (plain, sheen, sheen and sparkles, holographic foil and sparkles) and sets how often an unheld card comes up.

| Card | Kind | Rarity | Title | What it does | Cooldown |
|---|---|---|---|---|---|
| Reroll | Luck | Rare | The Wheel's Chosen | New hand of three, same game | Once per tournament |
| Fourth card | Luck | Rare | Crown of Gluttony | A fourth hero in your hand | Once per tournament |
| Swap | Luck | Legendary | Crown of Greed | Trade hands with your opponent, unseen; both unlock | Once per tournament |
| Clutch | Luck | Rare | The Clutch Crown | A Reroll, only in a final series | Every final |
| Recharge | Luck | Epic | Revitalize Regent | Reset one of your cards' cooldowns (outside a match) | Once per season |
| Rampage (proposed) | Luck | Epic | Maniac Monarch | Armed: win this game and your next hand has a fourth hero | Once per tournament |
| Peek | Rival | Epic | The Sharpshooter's Medal | See your opponent's three heroes, never their pick | Once per tournament |
| Steal | Rival | Legendary | Crown of Envy | Pick one of their heroes (blind, from the backs) into your hand; they're down to two; they unlock if it was their pick | Once per tournament |
| Sabotage | Rival | Epic | Retribution Royal | One random hero is struck from their next game's hand (this series) | Once per tournament |
| Copycat | Rival | Rare | Crown of Pride | After a lost game: your hand gets the hero that beat you | Once per tournament |
| Sin of choice | Rival | Legendary | Seven Sins Supreme | Use Fourth card, Swap, Steal or Copycat (the sins' cards), with that card's timing | Once per season |
| Taunt | Rival | Common | Have a Nice Day | Push a title holder: "{name} is coming for {title}" | Once a week |
| Challenge | Rival | Legendary | The Clash Belt | Call out a holder: a one-off best of 3 for their title (no tournament live) | Once per season |
| Call the role | Role | Epic | Arrival Ace | You choose this game's role (not one the series has had); both hands re-dealt; both unlock | Once per tournament |
| Veto | Role | Rare | Flicker Lord | The role is drawn again (not one the series has had); both hands re-dealt; both unlock | Once per tournament |
| Foresight | Role | Rare | Holy Crystal Diadem | See the next game's role now (it's drawn ahead, hidden) | Once per tournament |
| Respin | Role | Common | The Spin Doctor | Everyday match: spin the wheel again | Once a week |
| Call it | Role | Common | Showdown Sovereign | Everyday match: pick the role instead of spinning | Once a week |
| Redo | Guard | Legendary | The Comeback Crown | Armed: lose this game and it's wiped and replayed (same role, new hands) | Once per season |
| Shield | Guard | Epic | Aegis Bearer | Armed before a series in a title fight you're defending: you start it one win up | Every title fight |
| Freeze | Guard | Epic | The Winter Crown | Response: cancel a card just played on you (its effect is undone; both cards spent) | Once per tournament |
| Second wind | Guard | Rare | The Vengeance Vow | Armed: lose this game and your next hand has a fourth hero | Once per tournament |

### When cards are played

- One moment per game: **while you choose your hero, before you lock in**, even if your opponent already locked in. A card that changes their hand or the role unlocks them and they pick again.
- One card per player per game (a response with Freeze counts as that player's card for the game).
- Armed cards (Redo, Shield, Second wind, Rampage) are declared in that moment and settle on the saved result.
- Cooldowns are per holder and card: "per tournament" resets when the next tournament starts; "a week" is 7 days from use; "per season" at season change.
- Cards are visible: the opponent sees "{name} is choosing a card" (with the backs of their cards: how many, never which) while the collection is open, and every played card lands full screen on them ("Abdaal played") and in the tournament's feed for everyone.
- **Respond**: when a card lands on you, "Respond" opens your own cards; cards that can answer it (Freeze, and later others) are lit, the rest dark with "Can't answer {card}"; or "Let it go".
- Players without a login can't play cards (nobody can play for them without seeing their hand). A card they'd win goes to the runner-up instead, until the admin gives them a login (my call).

### Rules the reviewer asked about (my calls, for the owner to check)

- **"Your next hand"** (Second wind, Rampage) and **"their next hand"** (Sabotage) mean the player's next game in this tournament, whoever it's against. A pending effect is stored per player per tournament and lapses when the tournament ends. **Copycat** works after you lost your previous game in this tournament.
- **Shield** only in best-of matches (a one-game match can't be "one win up"); armed before any best-of series you play in a title fight you're defending; it adds to an existing head start (the Climb final's 1–0 becomes 2–0). Once per title fight.
- **Lock-in is your pick.** Today a pick can change until both have picked; for cards, your moment ends when you pick. Once both have picked, nothing more. **Steal** shows only the heroes they haven't picked (that they've picked is already public), so it never reveals or takes their pick; Swap and the role cards unlock a picker without saying which hero they had.
- **Card holder and title holder can differ** (runner-up rule, or someone left). When the card's title comes back, its card holder is entered automatically (like a defender, can't leave). A holder who is no longer an active member loses their cards (unheld).
- **Three at most:** if the champion and the runner-up already hold three, the card stays with whoever had it (or unheld). At release only Maniac Monarch is held, so nobody goes over three.

### How cards are won

- A tournament is announced: if someone holds its title's card, **the card is always on the line** (owner decision). If nobody does, it's on the line by chance: Common 1 in 2, Rare 1 in 3, Epic 1 in 4, Legendary 1 in 6 (my proposal). The announcement shows "On the line: {card}".
- The champion takes the title, and the card if it was on the line; it stays theirs until its title comes back and someone else wins.
- Three cards at most; if the champion already holds three, the card goes to the runner-up (my proposal).
- On release, holders of a card's title get the card (Abdaal: Rampage, if approved).

### Where it lives

- Core tables: `cards` (seeded: key, kind, rarity, title_id, cooldown kind), `card_holds` (league, card, user, since, until, won in tournament), `card_plays` (league, card, user, tournament, series, game, target user, played_at, response_to, state: applied/cancelled), and `tournaments.card_on_line` (nullable card).
- Core decides who holds what, cooldowns, the one-card-per-game rule, responses and the feed; it calls the game module's `CardEffects` (MLBB) to apply an effect to hands/roles and to say which cards can answer which.
- MLBB: effects on `mlbb_hands` (re-deal, extra hero, move a hero, swap, strike), on roles (`tournament_series_games`, pre-drawn next role for Foresight), and Redo (soft-delete the match, unlink it from the series, re-deal).
- Pushes: a card played on you, a card on the line when announced, Taunt.

### Screens (from the canvas)

- Match screen: a cards button top right with a count. It opens **your collection**: the cards fanned, the front one full size, swipe or tap to bring another forward; "Play {card}", or a greyed "Used in game 1" / "Back next tournament".
- One card design at every size (a small card is the whole card scaled).
- **Card library** (from the profile): "You hold 2 of 21" with your cards fanned; every card, full, by kind; a held card has its holder's framed face pinned under it; tap a card for a sheet: the card, who holds it ("Won in The Turtle Crown · played twice"), and one sentence on how to get it.
- Tournament page feed: "Cards played this tournament".

## 5. Phases

1. **Seasons and titles:** monthly seasons, title fights taking turns, retiring titles. Server and a few lines in the app.
2. **Profile photos and frames:** upload and crop, inked photo, frames by title, wear one title at a time; new Android build.
3. **Cards, held and won:** the deck, holdings, on the line at announcement, winning, the library. No playing yet.
4. **Playing cards in tournaments:** the collection on the match screen, playing, responding, every tournament card's effect (all but Respin, Call it, Taunt, Challenge).
5. **The rest:** Taunt, Challenge (a one-off title match), Respin and Call it (the everyday wheel moves to the server).
6. **Recaps:** a tournament recap (how it ended, the final game by game, your road, the hero that carried you, the game that got away, cards played) and the season recap additions.

Each phase is its own branch and PR, shipped only when the owner says.

## 6. Profile photos and frames

- Faces become **your photo**, else your initials (owner: no hero faces). Pick a photo, crop it square in Arena's own crop screen (web has no system crop), upload (`PUT /v1/me/photo`, JPEG/PNG ≤ 10 MB; the server crops, resizes to 512 px and re-encodes to JPEG, dropping hidden data; an inked version for poster places). Admin can clear any photo and set one for a player without a login. Signed-in only; guests see initials. New Android build (`expo-image-picker`).
- **Frames**: you wear one title at a time ("Change title" on your profile). Its frame: metallic with an ornament per title (mane, thorns, sparks, crystals, shield ring, hex shell, wheel, laurel…), the colour of the title's card kind, steel for a title without a card; **gold only for the season champion**. Owner: "exactly the direction".

## 7. Recaps

Tournament recap: the season recap's story player with its own pages (opens once for its players when it finishes; a Recap button on a finished tournament). Season recap adds the hero that carried you (most wins) and your tournaments. The owner's unfinished remark about the season recap is still open.

## Left to the builder

Wording inside the copy rules; animation timing (respect Reduce Motion); the lanes/positions of ornaments per title; exact migrations and DTOs; tests for: the turn-taking draw, card on the line odds (with an injected random), holding limit and runner-up, cooldowns, one card per game, unlock on hand/role change, Freeze undo, Redo wiping a game, Shield head start, Steal/Swap/Peek visibility (never the pick), photo limits and metadata stripping.

## Open for the owner

1. **When it goes live:** each phase during Season 2 as it's ready, or wait for Season 3 (1 February)? Phase 1 moves Season 2's end 9 hours earlier.
2. Rampage for Maniac Monarch: yes, or another power.
3. The unheld-card odds, the three-card limit with the runner-up rule, and the calls above.
4. The season recap remark.
