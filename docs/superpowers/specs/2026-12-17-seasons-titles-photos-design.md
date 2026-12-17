# Monthly seasons, title fights, themed titles, tournament recaps and profile photos

Status: draft for the owner's review, 2026-12-17. Companion: [the hero lanes sheet](2026-12-17-hero-lanes-sheet.md) (all 134 heroes, for checking).

## Why

The league plays a lot of short tournaments now (each one is announced a day after the last ends). The owner's friends asked for a season to be one month. With many tournaments a season, the titles become the story: who holds what, who can take it off them, and what the tournament was about. Three things serve that:

- **Seasons of one month**, so a season is a clear chapter.
- **Guaranteed chances to dethrone someone** every season, and new titles to win at the same time.
- **Titles that mean something**: a themed title is played with heroes that fit it (the Sharpshooter's Medal with marksmen, Gold Rush with gold laners).

And two things keep people motivated between them:

- **A recap after every tournament**, in the same tap-through story style as the season recap, and a richer season recap.
- **Your own face**: players can put their own photo as their profile picture.

## Goals, non-goals, anti-goals

Goals: everything above, working on phones (APK), the web app (iPhones, tablets, desktops) and for players without a login.

Non-goals:
- Changing the tournament formats or the per-game rounds just shipped (they stay as they are).
- Lore themes (regions, factions, rivalries): looked at and dropped by the owner, 2026-12-17; their hero groups are too small.
- Photo moderation tooling beyond the admin clearing a photo (a private friends' league).

Anti-goals (a failure even if it works):
- A tournament that changes rules halfway: a running tournament keeps the theme it started with; a change of rules lands on the next one.
- Losing or renaming a title someone holds or has played for.
- Themed tournaments that keep dealing the same handful of heroes.
- Breaking the hard rules: the winner stays stored, no player colours, the hero picker never shows history or win rates.

## Constraints

- Core never imports a game module (PLAN.md 1.1): seasons, titles, tournaments and photos are core; hero pools, lanes and hands are MLBB.
- Flyway: a new migration for every change; `ddl-auto=validate`.
- Every write records an event; timestamps `timestamptz` / `Instant`; the injected `Clock`.
- Releases: production deploys on merge to `main`; the owner says when to ship. The photo picker is a native module, so it needs **a new Android build** (the owner accepted this, 2026-12-17); everything else goes over the air.
- Rule changes that would affect a running season or tournament wait for its end, unless the owner says otherwise.

## 1. A season is one month

**Today:** a season follows the game's ranked seasons, two of ours per one of MLBB's, about 6½ weeks (`GameDefinition.SeasonCycle`, `parts: 2`). Season 2 ends 31 January 2027, 08:00 UTC.

**Change:** seasons follow calendar months, in the league's time zone (today `REMINDERS_ZONE`, default Asia/Riyadh; rename it `LEAGUE_ZONE`, keeping the old name as a fallback). A season ends at midnight starting the 1st of a month. A season that starts in the second half of a month (as Season 2 did, on 17 December) runs to the end of the next month, so none is shorter than about two weeks: the existing "at least half its length" rule.

- Season 2: ends at the start of 1 February 2027 (31 January 21:00 UTC instead of 08:00): 9 hours earlier. Season 3 is February, Season 4 March, and so on.
- The season end job, overtime while a tournament is live and the countdown band stay as they are.
- `seasonCycle` in `games/mlbb.json` is no longer used for season ends (it can go); `endAfter` becomes a core "end of month" rule.

Approaches considered: exactly 31 days from each start (drifts through the month, so "the January season" means nothing), or keep following MLBB's cycle (6½ weeks, what the friends asked to change). **Picked: calendar months** (my call; the owner said "1 month, like basically 31 days").

## 2. Title fights: at least three chances a season

**Today:** when a tournament is announced there's a 1 in 3 chance a held title comes back; otherwise a title never played for. A tournament takes about 3 days and the next one is announced a day after, so a month holds about 5 to 7 tournaments: on average two title fights, but about one season in eleven gets none.

**Change: new title and title fight take turns.** When a tournament is announced:
- If the last tournament (cancelled ones skipped) was for a new title and someone active holds a title, this one is a **title fight**: a held title comes back, its holder is the defender, as today.
- Otherwise it's a **new title** (one never played for in the league; once all have been, any title nobody holds now).
- Which held title comes back: the one that has gone longest without being on the line (since it was won or last defended), so the fights rotate through everyone who holds something.

So a month of about six tournaments has three title fights and three new titles, whatever happens. Season 2 has one holder (Abdaal, Maniac Monarch), so every other tournament is a shot at him; once titles spread, the fights rotate between holders. No extra logic for the number of holders: the rotation scales by itself.

Approaches considered: keep the dice with a higher chance (still random, can still miss a season), or a per-season quota ("at least two fights") that front-loads or back-loads them. **Picked: alternation**: guaranteed, simple to explain, and the app can say it ("Next up: a title fight").

## 3. Titles with a theme: role and lane

**Owner decision 2026-12-17: keep it simple.** A themed title deals heroes of one role or one lane, every game; no lore regions, factions or rivalries. The lore research showed why: the lore groups are small (the Abyss side has 11 heroes, Azrya and Vonetis 9 each), too few to keep dealing fresh hands of three through a long tournament, while every role and lane has 15 to 44.

### Lanes for every hero

The game's hero list gives each hero's roles but not their lanes, so lanes are new MLBB data: one entry per hero, the lanes they're played in ranked now (researched 2026-12-17 from mlbb.io's 16 Dec 2026 data, matching the MLBB wiki's recommended lanes). See [the hero lanes sheet](2026-12-17-hero-lanes-sheet.md). It lives in the repo (`seed/mlbb/lanes.json`), loaded at start into `mlbb_hero_lanes(character_id, lane)` by hero name, so fixing it is a commit. A hero added later by the hero sync has no lane until it's added to the file: it is dealt in role and open tournaments only.

Pool sizes:

| Pool | Heroes | Pool | Heroes |
|---|---|---|---|
| Gold lane | 22 | Marksman | 23 |
| EXP lane | 44 | Mage | 33 |
| Mid lane | 31 | Tank | 25 |
| Jungle | 38 | Support | 15 |
| Roam | 36 | Assassin / Fighter | 29 / 44 |

A role counts a hero's second role too (as dealing by role does today). The longest possible run, about 13 games for one player in one tournament, needs 15 heroes to never repeat one; every pool has that. Hands still fall back to heroes already played, then to any hero, so nothing ever blocks a game.

### Kinds of titles

Every title is open, role or lane; a tournament keeps its title's kind from announcement to the end.

| Kind | What it deals | Round label | Example |
|---|---|---|---|
| Open | Today's rounds: each game draws a role | "Game 2: Tank" | Seven Sins Supreme |
| Role | That role's heroes, every game | "Game 2: Marksmen" | The Sharpshooter's Medal |
| Lane | That lane's heroes, every game | "Game 2: Gold lane" | Gold Rush |

Both players are dealt from the same pool, blind and private, as today.

### The title list (120 now: 61 kept, 59 retired)

Kept titles keep their ids. **Maniac Monarch** (held by Abdaal, played for in Season 1) is kept; a title that is held or has been played for is never retired or renamed. Retiring is a flag (`titles.retired_at`), not a delete: retired titles are never drawn and stay readable in history.

**Role (6):** The Sharpshooter's Medal (Marksman), The Arcane Diadem (Mage), The Shield Wall (Tank), The Healer's Halo (Support), The Silent Blade (Assassin), The Iron Gauntlet (Fighter).

**Lane (7):** Gold Lane Royalty and **Gold Rush** (renamed from The Golden Lane, never played for) (Gold), Tyrant of the EXP Lane (EXP), Emperor of the Mid Lane (Mid), Warden of the Jungle and Retribution Royal (Jungle), The Roam King (Roam).

**Open (48):** Lord of the Land of Dawn, The Turtle Crown, Savage Supreme, Maniac Monarch, The Mythic Throne, Mythical Glory, First Blood Baron, Shutdown Specialist, The Comeback Crown, Late Game Legend, Early Game Overlord, Ace of Aces, Glory of Dawn, Godlike, The Legendary Streak, The Unstoppable, The Clutch Crown, Have a Nice Day, The Underdog's Crown, the seven Crowns of the sins and Seven Sins Supreme, The Clash Belt, The 1v1 Throne, Duelist of Dawn, Showdown Sovereign, The Face-off Crown, The Wheel's Chosen, and the Land of Dawn's places and powers as names only: Banner of Moniyan, Cadia Riverlands Crown, The Dragon Altar, The Eruditio Prize, Champion of the Northern Vale, The Frost Crown, Moonlit Champion, Sovereign of Vonetis, Lord of the Celestial Palace, The Final Stand, Dawnbreaker, Abyss Walker, Heir of the Land of Dawn, Crown of the Abyss, Grandmaster of Grudges.

**Retired (59), the ones that don't make sense as a tournament here:** game modes we don't play (Classic Champion, Ranked Royalty, The Draft Pick Diadem, The Custom Room Cup, The Lobby Legend, The Brawl Belt); items (The Blade of Despair, The Immortality Shard, The Winter Crown, Holy Crystal Diadem, The Blood Wings Badge, Endless Battle Crown); battle spells other than Retribution (The Battle Spell Belt, Flicker Lord, The Purify Prize, Sprint Sovereign, The Vengeance Vow, Aegis Bearer, The Execute Edict, The Inspire Insignia, Arrival Ace, Revitalize Regent, Flameshot Royalty); map objectives and 5v5 things a 1v1 doesn't have (Keeper of the Lord Pit, Lord Slayer, Turtle Tamer, The Sacred Turtle, The Golden Turtle, The Buff Thief, The Tower Breaker, The Base Raider, The Last Hit, King of Kill Steals, The Executioner, The Unkillable, The Monster Kill, Double Kill Duke, Triple Kill Throne); repeats (Immortal of Moniyan, Monster of the Mid, Jungle Emperor, Fist of the Jungle, The Jade Dragon, The Serpent Crown); names with no link to anything (The Elite Seal, Champion of the Arena, Blade of Dawn, The Spin Doctor, Sunfall Sovereign, The Ember Crown, The Storm Crown, The Thunder Belt, The Iron Lotus, The Crimson Banner, The Obsidian Throne, The Wolf King, The Phoenix Feather, The Lion's Mane, Warlord of the Watchtower).

That leaves 61 titles: 13 themed, 48 open. **A new title is themed half the time** while themed ones are left (my call: otherwise only about 1 in 5 new titles would be themed); a title fight brings back whatever kind the title is. At about three new titles a month the open ones last over a year; new titles (themed or not) are a migration away.

### Where it lives

- Core: `titles.retired_at`; the title draw (section 2) skips retired titles and asks the game module which titles are themed for the half-and-half draw. Core knows nothing about roles or lanes beyond what it does today.
- MLBB: `mlbb_title_themes(title_id, kind, value)` (`role`/`Marksman`, `lane`/`Gold`), seeded with the 13 above. A tournament's theme is its title's, read when it's announced and kept on the tournament (`mlbb_tournament_themes`), so a later change to a title never changes a running tournament.
- Dealing (`TournamentHeroes.deal`): for a themed tournament the pool is the role's or the lane's heroes instead of the game's drawn role, with the same fallbacks, never a banned hero.
- Round labels: core still draws a role per game (it stays game-agnostic); for a themed tournament the MLBB module supplies the label shown instead ("Gold lane", "Marksmen") through the module registry, as it supplies hands today.

### What the app shows

- Tournament page header: the title, then one line for a themed one ("Every game: gold lane heroes"); nothing for an open title.
- Your-turn card and hand sheet: "Game 2 · Gold lane".
- Events tab: "Next up: a title fight" or "Next up: a new title", under the current tournament or before the next is announced.

## 4. Recaps

**Today:** the season recap is a tap-through story (how it ended, your record, most played hero, hero to let go of, rival, titles, poster), built from a list of pages (`season/pages.ts`) and drawn by `SeasonRecap`.

**New: a tournament recap**, the same story player with its own pages. It opens by itself once per device for the tournament's players the next time they open the app after it finishes (within 7 days), and any time from a "Recap" button on a finished tournament's page (for everyone in the league). Pages (a page with nothing to say is left out):
1. **How it ended:** the champion and the title: new, defended (with the defence count) or taken from someone.
2. **The final, game by game:** each game's round, the two heroes and kills, the winner in amber.
3. **Your road:** each of your series in order with its score, where you went out.
4. **The hero that carried you:** your most wins in the tournament (ties: most kills), printed big ("Alucard. 3 wins.").
5. **The one that got away:** your loss with the biggest kill gap, or a final you lost.
6. **Your title:** what you won or kept or lost.

**The season recap gains:**
- **The hero that carried you this season** (most wins, which isn't always the most played).
- **Your tournaments:** how many you played, how far you went each time, titles won, defended and lost.

The owner mentioned noticing something about the season recaps and didn't finish; open item below.

## 5. Your own profile photo

**Today:** a player's face is a hero portrait they pick, else the hero they've won with most, else their initials (MLBB, `mlbb_avatars`). PLAN.md says no uploads (2026-12-11). **Owner decision 2026-12-17: players can put their own photo**, and Android players install a new build for it.

**Change:**
- Faces become: **your photo**, else your picked hero, else your most-won hero, else initials. Photos are core (a person, not a game), so every game's screens use them; the hero options stay in the MLBB module.
- **Adding one:** in the profile sheet's face picker, a "Your photo" row above the heroes: pick from the phone (Android: the system picker; web, iPhones included: the browser's file picker), then Arena's own square crop screen (drag and pinch, the same on every device; the web picker has no crop of its own), then Save. Change or remove it the same way; removing goes back to the hero face.
- **Server:** `PUT /v1/me/photo` (signed in, multipart: the file and the crop square), at most 10 MB, JPEG or PNG. It decodes, crops, resizes to 512 px and re-encodes to JPEG, which drops everything hidden in the file (location, camera). JPEG because the server can read and write JPEG and PNG but not WebP or HEIC (the inked paintings are JPEG too); iPhones' browser turns its HEIC photos into JPEG when picking one, and anything else gets "Pick a JPEG or PNG photo." (my call). It also makes the inked version for the places faces are inked, with the inking code moved from MLBB's `InkPrint` into a core image package. Stored in the existing `/data/uploads` volume, one row per user (`user_photos`, with a version for caching). `DELETE /v1/me/photo`; the admin can clear anyone's (`DELETE /v1/users/{id}/photo`) and set one for a player without a login (`PUT /v1/users/{id}/photo`, from that player's row in Settings › Players), as the admin already acts for them in tournaments (my call). Served signed-in only, like hero portraits, with an ETag; guests see initials.
- Records `lists.updated` in each of the player's leagues, so everyone's screens pick the new face up.
- PLAN.md's "no uploads" rows and CLAUDE.md's hard rule change to "player photos only, re-encoded on the server; no other uploads".
- **Android:** `expo-image-picker` is a native module, so the app's fingerprint changes: a new APK, built and shared like the last one. Until a player installs it, their phone keeps today's app (over-the-air updates only reach builds with the same fingerprint), so nothing breaks.

## Order of work

1. Monthly seasons and title fights (small, server and a line in the app). Season 2's end moves 9 hours earlier.
2. Hero lanes and themed titles (the owner checks the lanes sheet first).
3. Tournament recap and the season recap additions.
4. Profile photos and the new Android build.

Each ships when the owner says; none changes a tournament that's already running (a running tournament keeps the title kind it started with; the alternation starts with the next announcement).

## Left to the builder

- Exact wording of new labels and recap lines, inside the copy rules (one line, sentence case, no chips).
- The crop screen's gestures and the recap pages' layout, following the existing recap and the Scorecard design.
- The lanes loader: matching entries to heroes by name (log unknown names, never fail the start).
- Tests: the alternation over a season, each title kind's dealing, the half-themed draw, retired titles never drawn, the month-end rule across a year (including February and a late start), photo upload limits and metadata stripping.

## Open items for the owner

- **When it goes live:** each part during Season 2 when it's ready, or all of it held until Season 3 starts on 1 February? (Moving Season 2's end 9 hours earlier and starting the title-fight turns are the only things that touch the season already running; themed titles only affect tournaments announced after they ship.)

- **The lanes sheet:** check it.
- **The title list:** anything retired you want back, or new names you want (themes for them are easy to add).
- **The season recap:** you started to say you'd noticed something about it.
