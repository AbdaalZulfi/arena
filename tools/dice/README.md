# The Lucky Lives dice

The dice roll itself is app code (`apps/mobile/src/core/dice`): three.js on the phone's graphics chip
through expo-gl. This folder makes what that scene is built from, ahead of time, so the phone only has to
draw.

- `draw.js` draws every surface on a canvas (each face's mark, its glow, its wear, the edges, the table)
  and renders every sound from noise and tones. The surfaces come out as sheets of tiles, three by two:
  the four marks and the edge wear on each (the order is `TILE` in the app's `engine.ts`).
- `node bake.mjs` runs it in a headless Chrome and writes the results to `apps/mobile/assets/dice/`
  (pictures as .jpg, sounds as .wav). Commit them. It needs no packages, only a Chrome: the one Playwright
  keeps for the border studio is found by itself, or set `CHROME_PATH`.
- `node throws.mjs` throws three dice with real physics (cannon-es; `npm install` first), keeps the good
  throws and writes them to `apps/mobile/src/core/dice/throws.ts`. Commit it. The app plays one back and
  paints the faces to suit the result, so no physics runs on the phone. The die, the hand and the table in
  it must match `engine.ts`.

The app cannot draw on a canvas itself (a phone has none outside a web view), which is why the pictures
are baked; the throws are recorded because working one out on a phone costs frames.
