# Challenge with a stake, and packs that are never empty

Owner, 2026-12-18, while testing the cards on his phone. Challenge is decided and not built yet; the packs are decided and built.

## Challenge

**Why:** today a Challenge costs the challenger nothing but the card: a best of 3, only the holder's title on the line, and the card stays. The owner wants a call-out that the challenger thinks twice about.

**What it is now**

- You call out a title holder for a **best of 5**. It is a tournament of its own between the two of you: a role drawn for every game, hands dealt and picked blind, cards playable, like any tournament match.
- **Both titles are on the line.** You play for theirs; they play for one of yours. Whoever wins holds both.
- **The holder picks** which of your titles they play for. If you hold one title, it's that one and nothing is asked.
- **No title, no Challenge.** The card can't be played by someone who holds no title.
- **It runs beside whatever is open.** A tournament being open no longer stops a Challenge; the Challenge is a second tournament.
- **The card is used up.** Playing it takes it out of your cards and nobody holds it. It can come back out of a tournament pack.
- **No rematch.** Both risked a title, so the result stands. (Today's free rematch for a dethroned holder goes.)
- **No power cards (owner's idea 2026-12-18, my recommendation, waiting for his final word):** a Challenge is played raw. Nobody plays a card in it, so the Challenge card is the only power-up involved and it's a clean duel; tournaments stay where cards matter.

**How it goes**

1. You open Challenge from your cards and choose whose title you want.
2. The holder is told and chooses which of your titles they play for. Skipped when you hold only one.
3. The best of 5 starts.
4. The winner takes the loser's title on the line and keeps their own. The Challenge card is already gone.

**Calls made here, not asked (say if any is wrong)**

- A title that is being played for in an open tournament can't be part of a Challenge, on either side.
- A player is in one Challenge at a time.
- If the holder doesn't choose within a day, Arena draws one of the challenger's titles and the match starts.
- A Challenge gives no pack, as today.
- The title's power card follows the title the way it does in any tournament: the Challenge moves titles only.

**What it touches**

- `TournamentService.challenge` and `whyNoChallenge` (stake, no "wait until the tournament is over"), `TournamentEngine` (best of 5; two titles change hands when it ends), `TitleRematches` and the rematch endpoint and screen (removed), `ChallengePower` (needs a title; the card leaves its holder), the events and tournament screens (two tournaments open at once), a step for the holder to choose the stake.
- A migration for the stake on a tournament (the challenger's title on the line, and whether it has been chosen).

## Packs: no odds (decided and built 2026-12-18)

The proposal with weights was not taken. The owner: "We'll remove the odds. If you win a title, you get the power up that's linked to it. Later on, if we feel like a card is too broken, we'll start having more logic to it."

- A tournament's champion gets a pack, and the title's card is always inside. Scratching takes it from whoever holds it.
- Rarity stays, as the card's look only.
- A Challenge still gives no pack, so the Challenge card comes back when its title's tournament is won.
