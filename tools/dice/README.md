# The Lucky Lives dice

The dice roll itself is app code (`apps/mobile/src/core/dice`): three.js on the phone's graphics chip
through expo-gl, cannon-es for the throw. This folder makes what that scene is built from.

- `draw.js` draws every surface on a canvas (each face's mark, its glow, its wear, the edges, the table)
  and renders every sound from noise and tones.
- `node bake.mjs` runs it in a headless Chrome and writes the results to `apps/mobile/assets/dice/`
  (pictures as .jpg, sounds as .wav). Commit them. It needs no packages, only a Chrome: the one Playwright
  keeps for the border studio is found by itself, or set `CHROME_PATH`.

The app cannot draw on a canvas itself (a phone has none outside a web view), which is why these are baked.
