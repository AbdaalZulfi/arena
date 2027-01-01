# The Lucky Lives dice

The dice roll itself is app code (`apps/mobile/src/core/dice`): three.js on the phone's graphics chip
through expo-gl. This folder makes what that scene is built from, ahead of time, so the phone only has to
draw.

- `draw.js` draws every surface on a canvas (each face's mark, its glow, its wear, the edges, the table's
  stone and the ring engraved in it)
  and renders every sound from noise and tones. The surfaces come out as sheets of tiles, three by two:
  the four marks, the edge wear and a worn face with no mark on each (the order is `TILE` in the app's
  `engine.ts`).
- `atlas.js` draws what the Play table's dice carry, which is only known in the app and so is laid on
  blank faces there as patches: `icons.png` (the role icons) and `letters.png` (the letters of a name). Each
  is one picture whose red, green and blue are three measurements (the neon tube, its hot core, the depth
  of the cut), so it is saved without loss. Their layout is repeated in the app's `marks.ts`. A letter is
  solid (lit all through), an icon a tube along its lines.
- `model/die.glb` is a die modelled in Blender that the owner is trying beside the app's own
  (`model/README.md` says where it came from). `node model.mjs` unpacks it for the app: its shape into
  `apps/mobile/src/core/dice/model.ts` and its three pictures into `apps/mobile/assets/dice/die-*`. Commit
  both. The app reads no model file: a loader for one wants a browser's image element, which a phone lacks.
- `model/lucky.glb` and `model/tray.glb` are the owner's own Lucky Lives die and its tray, modelled in
  Blender (Settings, "Try the new Abdaal-made dice"; PLAN.md 3.9). `node tray.mjs` (`npm install` first)
  unpacks both into `apps/mobile/src/core/dice/trayModel.ts` and records the throws that drop three such dice
  into that tray in `trayThrows.ts`. Commit both. The spots the dice hang at, the die's size and the tray's wall
  in it must match the app's `tray.ts`. The Blender scripts that make the models are kept outside the repo.
- `node bake.mjs` runs it in a headless Chrome and writes the results to `apps/mobile/assets/dice/`
  (pictures as .jpg or .png, sounds as .wav). Commit them. Name the files you changed (`node bake.mjs
  faces.jpg icons.png`) to write only those: the sounds come out a sample or two different every time. It needs no packages, only a Chrome: the one Playwright
  keeps for the border studio is found by itself, or set `CHROME_PATH`.
- `node throws.mjs` throws three dice with real physics (cannon-es; `npm install` first), keeps the good
  throws and writes them to `apps/mobile/src/core/dice/throws.ts`. Commit it. The app plays one back and
  paints the faces to suit the result, so no physics runs on the phone. The die, the hand and the table in
  it must match `engine.ts`.

The app cannot draw on a canvas itself (a phone has none outside a web view), which is why the pictures
are baked; the throws are recorded because working one out on a phone costs frames.
