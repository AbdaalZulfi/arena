# Tournament rounds, double elimination and the automatic next tournament (2026-12-17)

## Why
A series used to be one role and one hero per player for every game. A bad hand or a bad role in
game 1 decided the whole series. Each game is now its own round, so whoever is behind gets a fresh
chance (user, 2026-12-17). A second format, modelled on the MLBB M5 World Championship knockout, adds
a tournament where losing one series doesn't knock you out. Tournaments follow one another by
themselves.

## Decided with the user
- **Every game is its own round.** Each game of a series has its own role and its own hand of three.
  They're made **on the fly**: game N+1's role is drawn, and its hands dealt, only once game N is
  saved; game 3 only if the series gets there. Never the same role twice in one series.
- **Hands**: still blind, still never a hero this player has played earlier in the tournament
  (earlier games of the same series included), never a banned hero. Between games the same flow as
  today: each player picks on their own phone from their Your turn card, then Play.
- **Series lengths**: Climb rungs best of 3, the final best of 5 (seed 1 keeps the 1–0 head start).
- **Rounds tab back** on the tournament page (Overview · Rounds · Bracket): Your turn, then each
  series with its games one by one (game, role, both heroes, kills, who won).
- **Double elimination** ("M5 scaled down"): a group stage where everyone plays everyone once (best
  of 1) sets the seeds; then upper bracket (3 players: upper semi seed 2 vs 3, upper final seed 1 vs
  the semi winner), lower final (the two who lost once), and a grand final best of 5, both at 0–0.
  Upper and lower series are best of 3. Out after losing two series. With 4 players: two upper semis
  (1 v 4, 2 v 3), upper final, lower round 1 (the semi losers), lower final, grand final. With 5+:
  the top four of the group. With 2: a single best-of-5 final.
- **No entry deadlines** (user, 2026-12-17): a tournament is announced and stays open to join until
  the admin presses **Start**, whenever he wants. No join-by time, no auto-start, no last call.
- **Always a surprise**: the format is always drawn, never the same as the tournament before it; the
  title is drawn as today. The admin no longer picks a format or a time.
- **Next tournament by itself**: one day after a tournament ends (champion or cancelled), a job
  announces the next one. My call: everyone who played the one that ended is entered (they can leave);
  others join as usual.

## How (my calls)
- Core: `tournament_series_games (series_id, game, role)` holds the roles of games 2+; game 1's role
  stays on the series. The current game is the number of games played + 1. `requirePlayable` checks
  the current game's role. A series match can't be changed or deleted while a later game of the same
  series exists.
- MLBB: `mlbb_hands` and `mlbb_hand_picks` get a `game` column (part of the key); hands, picks,
  Face-off and the save check all use the series' current game.
- `tournaments.created_by` and `join_by` become nullable (announced by Arena; no deadline). Old
  tournaments with a join-by keep their behaviour.
- API: `SeriesDto` gains `games` (each game's number, role and match id) and `role` is the current
  game's role.

## Not doing
No Swiss stage (needs far more than three players). No bracket reset in the grand final.
