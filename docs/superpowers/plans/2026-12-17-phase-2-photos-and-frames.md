# Phase 2: Profile photos and title frames Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player's face is their own photo (else initials) inside the frame of the title they wear; no hero faces.

**Architecture:** Core owns photos (`user_photos` with the JPEG bytes in the database, like hero portraits; a signed-in image endpoint). The phone crops and resizes to 512 px (`expo-image-manipulator`, also on web) before uploading, so uploads are small (no proxy limits) and upright; the server checks, squares and re-encodes. and frames (`titles.frame` from the seed CSV, `league_members.wears`). `MemberDto` carries `photo` (version) and `frame`, so every screen that has the league already has what a face needs. The app's faces become one core `Face` (photo or initials in an SVG `TitleFrame`); MLBB's `PlayerFace` calls it.

**Tech Stack:** Spring Boot 4.2 (ImageIO + TwelveMonkeys, Thumbnailator), Flyway; Expo SDK 58, `expo-image-picker` (new native module → new APK), react-native-svg, gesture-handler + reanimated for the crop.

**Spec:** `docs/superpowers/specs/2026-12-17-title-power-cards-design.md`, section 6; frames on the canvas https://claude.ai/artifact/FLqp8jDBxJZ2gxFwtXHXbe ("Frames").

## Global Constraints

- Upload: JPEG or PNG (what Java reads), at most 2 MB (the phone sends ~512 px); anything else `400 PHOTO_FORMAT` "Pick a JPEG or PNG photo."; stored as a 512×512 JPEG (re-encoding drops all metadata).
- Photos are served signed-in only, like hero portraits; guests see initials.
- Frames: ornaments `mane`, `turtle`, `thorns`, `sparks`, `crystals`, `aegis`, `wheel`; colours `steel`, `amethyst`, `ruby`, `emerald`, `sapphire`; `laurel`/`gold` only for the season champion. Card titles take their card's kind colour (spec 4); every other kept title is steel.
- Wear one at a time: `league_members.wears` = null (automatic), `champion`, or `title:<id>`; automatic = last season's champion frame, else the most recently won held title, else none.
- Under 40 px a face shows its frame as a plain 2 px ring in the frame's colour (ornaments only from 40 px).
- Every write records `lists.updated` in each league of the user; no player colours in the UI (frames belong to titles, not players); amber stays for winners.
- After DTO/endpoint changes: `./mvnw verify` → openapi.json; regenerate schema.ts; commit both.

## Review Focus

- A huge or odd photo (a 6000×4000 phone picture, a PNG with transparency, an EXIF-rotated JPEG): it must come out upright, square and small; transparent areas on the dark background.
- A crop square that runs past the picture's edge (or none sent): clamp it, else take the centre square.
- A player who wears a title and then loses it: the frame falls back to automatic, never shows a title they no longer hold.
- Web (iPhones): the browser's file picker gives a blob/data URL; the upload must work there, and cancelling the picker must not leave a spinner.
- A player without a login: only the admin can set or clear their photo.

---

### Task 1: Photos on the server

**Files:** Create `api/src/main/java/com/abdaalrana/arena/users/photos/{PhotoService,PhotoController,PhotoImages}.java`; migration `V20__photos_and_frames.sql`; modify `leagues/ReadDtos.java` (`MemberDto`), `leagues/LeagueReadService.java`. Test: `users/photos/PhotoIntegrationTest.java`, `PhotoImagesTest.java`.

**Interfaces:**
- Produces: `PUT /v1/me/photo` (multipart `file`: the cropped square from the phone), `DELETE /v1/me/photo`; admin `PUT|DELETE /v1/users/{userId}/photo`; `GET /v1/photos/{userId}?v={version}` (signed in, `image/jpeg`, ETag `"v{version}"`, `Cache-Control: private, max-age=31536000, immutable`); `MemberDto.photo: Integer|null` (version).
- `PhotoImages.square(byte[] input): byte[]` (centre square if not square, JPEG 512).

- [ ] V20: `create table user_photos (user_id bigint primary key references users(id) on delete cascade, version int not null, content bytea not null, updated_at timestamptz not null);`
- [ ] Failing `PhotoImagesTest`: `aBigPictureComesOutA512SquareJpeg` (4000×3000 PNG → 512×512 JPEG, the centre kept); `transparencySitsOnTheDarkBackground`; `notAPictureIsRefused` (`PHOTO_FORMAT`).
- [ ] Implement `PhotoImages` (ImageIO read; centre square; Java2D bicubic to 512; JPEG quality 0.85; transparent → `#111827`).
- [ ] Failing `PhotoIntegrationTest`: upload as a player → member list shows `photo: 1`, `GET /v1/photos/{id}?v=1` is a JPEG for a signed-in user and 401 without a token; a second upload → version 2; delete → `photo: null`; over 2 MB → 400 `PHOTO_TOO_BIG`; a player can't set another's photo (403); the admin can set and clear a login-less player's photo.
- [ ] Implement service/controller (bytes in `user_photos`; `lists.updated` per league); `MemberDto.photo`; `spring.servlet.multipart.max-file-size: 2MB`.
- [ ] Run the tests → PASS. Commit "Profile photos: upload, crop, serve".

### Task 2: Frames on the server

**Files:** V20 (part 2), `seed/mlbb/titles.csv` (column `frame`), `TitlePoolSync`, `Title`, `leagues/ReadDtos.java` (`FrameDto`), `LeagueReadService`, new `leagues/FrameController.java` (or in `MeController`). Test: `leagues/FrameIntegrationTest.java`.

**Interfaces:**
- Produces: `titles.frame text` (`"ornament/colour"`); `league_members.wears text`; `record FrameDto(String label, String ornament, String colour)`; `MemberDto.frame: FrameDto|null`; `TitleHoldDto.frame: FrameDto|null`; `PUT /v1/leagues/{leagueId}/me/wears` body `{ wears: "auto" | "champion" | "title", titleId?: number }` → the updated `MemberDto`; `400 NOT_YOURS` when you don't hold it or weren't the champion.
- Seed parse: CSV header `name,retired,frame`; `SeedTitle(name, retired, frame)`.

- [ ] V20 part 2: `alter table titles add column frame text; alter table league_members add column wears text;`
- [ ] CSV: a `frame` for every kept title (the 20 card titles in their card's colour per the spec's deck table; the rest steel), ornaments chosen by meaning (crowns of the sins → thorns, frost/crystal → crystals, shield/aegis → aegis, wheel/spin → wheel, lightning/flicker → sparks, turtle/lord → turtle, beasts and feats → mane). Sync writes `frame` for every title (not only new ones).
- [ ] Failing `FrameIntegrationTest`: a champion of the last ended season with no choice shows the gold laurel "Season N champion"; winning a title shows its frame automatically; `wears: title` with a held title shows it; with a title not held → 400 `NOT_YOURS`; after losing the worn title the member's frame falls back to automatic.
- [ ] Implement (frame resolved when building `MemberDto`; `TitleHoldDto.frame` from the title).
- [ ] Run → PASS. Commit "Title frames: wear one at a time".

### Task 3: Faces in the app

**Files:** Create `apps/mobile/src/core/faces/{Face,TitleFrame,usePhoto}.tsx`; modify `games/mlbb/stats/PlayerFace.tsx` (renders `Face`; props `userId`, `name`, `size`, `crowned?`), its ~12 call sites (pass `userId`), `games/mlbb/faces.tsx` (`ProfileAvatar` → `Face`; drop `faceOf`/`chosenHero` face logic and the hero face picker), `games/registry.ts`.

**Interfaces:**
- Produces: `Face({ userId, name, size, crowned? }): JSX` (reads the current league's members via `useLeagueCore`); `TitleFrame({ ornament, colour, size }): JSX` (SVG, the canvas frames ported from `build2.js` `frameSvg`).

- [ ] `TitleFrame` with the 7 ornaments + laurel, colours from the spec (`light/mid/dark` per colour as on the canvas).
- [ ] `Face`: photo (expo-image with the auth header, `?v=` version) or initials; frame from `member.frame` (ring under 40 px); amber ring only when `crowned`.
- [ ] Swap every `PlayerFace` call to `userId`; remove hero-face code paths; `tsc --noEmit` strict clean.
- [ ] Look at it on the local web app (Stats, Settings, a tournament page) in light and dark. Commit "Faces: your photo in your title's frame".

### Task 4: Picking, cropping, wearing

**Files:** `npx expo install expo-image-picker expo-image-manipulator` (+ `app.json` plugin with the photos permission text); create `apps/mobile/app/photo-crop.tsx` (or a page component in `src/core/faces/CropScreen.tsx`); modify the profile sheet (`games/mlbb/faces.tsx` `ProfileHero` → core profile header), Settings › Players (admin: a photo action for players without a login).

- [ ] Profile: tapping your face offers "Change photo", "Remove photo" (when set) and "Change title" (a sheet listing the frames you can wear: automatic, champion if you are, each held title with its frame).
- [ ] Crop screen: the picked picture under a fixed square; drag to move, pinch to zoom (gesture-handler + reanimated; works on web); "Use photo" crops and resizes to 512 with `expo-image-manipulator` (JPEG 0.9) and uploads; Cancel returns.
- [ ] Upload with `FormData` (web: fetch the blob URL first); invalidate the league query; toast "Photo updated"; errors use the API message.
- [ ] `tsc`, CI-style typecheck/tests, web export; try it on the local web app end to end (pick, crop, upload, see it in Stats; change title). Commit "Change your photo and the title you wear".

### Task 5: Plan, ship, APK

- [ ] PLAN.md: 1 (uploads row), 8.x faces, 9.3d, 13 (photos); CLAUDE.md hard rule "No uploads" → "Player photos only, re-encoded on the server; no other uploads".
- [ ] `./mvnw -q verify`; back up the live DB; PR; merge when green; verify V20, a photo upload in production, frames for Abdaal (Maniac Monarch, amethyst wheel? as the CSV says).
- [ ] New APK: `eas build -p android --profile production`, then publish it as before (PLAN.md 13: `/var/www/arena-downloads/arena.apk`, the release record) so Android players are told.
