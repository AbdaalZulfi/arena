# The dice

The dice are app code (`apps/mobile/src/core/dice`): three.js on the phone's graphics chip through expo-gl. There
is one set of them, in one tray: the Lucky Lives roll and the Play tab both use it (PLAN.md 3.9 and 8.1). This
folder makes what that scene is built from, ahead of time, so the phone only has to draw. There are no pictures.

- `model/` holds the owner's own models, made in Blender: `lucky.glb` (the Lucky Lives die: two skulls, two zeros on
  +Z and -Z, two pairs of swords), `roles.glb` (a die with the six role marks) and `tray.glb`. The Blender scripts that
  make them are kept outside the repo. The app reads no model file: a loader for one wants a browser's image
  element, which a phone lacks.
- `node tray.mjs` (`npm install` first) unpacks the models into `apps/mobile/src/core/dice/trayModel.ts` and records
  the throws, with real physics (cannon-es), in `trayThrows.ts`. Commit both. The app plays one back and turns the
  dice in it to suit the result, so no physics runs on the phone. The spots the dice hang at, the die's size and
  the tray's wall in it must match the app's `tray.ts`. The role die is taken apart into its body and six tiles,
  because which roles are on a die is only known in the app, which puts the tiles together (`faces.ts`).
- A player's letters need nothing from here: the app cuts them into their die itself, from the name.
- `node traySounds.mjs` makes the sounds from tones and noise and writes them to
  `apps/mobile/src/core/dice/trayBank.ts` (commit it). Give it a folder to also get each as a .wav to listen to.
