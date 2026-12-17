# Phase 5: Challenge

**Goal:** the Challenge card calls out a title holder to a one-off best of 3 for their title, outside tournaments, once a season.

**Spec:** `docs/superpowers/specs/2026-12-17-title-power-cards-design.md` (section 4, phase 5).

## Decisions (owner, 2026-12-18)

- Title only: the title's power card stays where it is (cards come only from tournaments).
- Go-ahead on the calls below.
- Rematch: whoever loses a title to a Challenge gets one free rematch that season (best of 3, against whoever holds it then). If they held the title's card: win the title back and it stays theirs; lose the rematch and it goes to the new holder at once; no rematch by the season's end and it goes then. (My call, so a rematch never reveals who holds a card: every dethroned holder gets one, card or not; a rematch brings no rematch.)

## My calls

- A challenge is a tournament with `format = 'challenge'`: the challenger and the holder, one best-of-3 match (a one-rung Climb, `wins_needed = 2`), live at once. The holder defends (`defender_user_id`), can't back out; no card on the line.
- Only when the league has no tournament announced or live, and a current season. Only a title held now by another active member.
- Cards can be played in its games (it's a final: Clutch works; the holder can Shield).
- A player without a login can be challenged; the admin picks for them, as in tournaments.
- It isn't a turn in the title fight / new title rotation, its format isn't "the format just played", and its end doesn't schedule the next tournament. If the next tournament's announcement fell while it was live, the announcement goes out when it ends.
- Its matches count for the season like any tournament's.
- Pushes: the holder ("{A} challenged you"), the rest of the league ("{A} challenged {B}").

## Server

- V23: `challenge` in `tournaments_format_check`; `title_rematches`.
- `TitleRematches`: opens a rematch when a challenger wins, settles it when the rematch ends, hands the card over at `season.closed`; an admin cancelling a rematch gives the chance back.
- `Bracket.CHALLENGE` (not in `FORMATS`); `TournamentEngine.generate` makes the one rung; `scheduleNext` skips a challenge; `TournamentService.challenge(leagueId, titleId, challengerId)`; `fightTurn`, the last-format query and `announceNext` ignore challenges; a challenge that ends after the announcement was due announces it.
- `CardPlays.challenge(leagueId, titleId, userId)` and `challengeOptions(leagueId, userId)`: holds the card, its season cooldown, records the play (`effect = 'challenge'`, in the challenge's feed).
- `GET /v1/me/leagues/{l}/challenges` (who you can challenge, your rematches, or why not), `POST` the same with `{titleId}`; `POST /v1/me/leagues/{l}/rematches/{id}`.
- Tests: creates a live best of 3 against the holder, no card on the line; once a season; refused with a tournament open, without the card, for your own or an unheld title; the winner takes the title and its card stays put; the rotation ignores it.

## App

- A rematch: "Win {title} back" with "Rematch {holder}" on the Events tab and on the finished challenge's page.
- My power cards: "Use Challenge" on the Challenge card opens "Challenge whom?" (their titles, or why not); pick one, footer "Challenge {name}"; then open the challenge.
- `FORMAT_NAMES.challenge = 'Challenge'`, its gist and steps on the tournament page.
