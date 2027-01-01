# Power cards

The pictures of the power cards (PLAN.md 3.9) are made in Blender, outside this repository. `art.mjs` brings a
finished set into the app and writes `core/cards/art.ts`:

    node tools/cards/art.mjs <folder with the pictures>

For every card in `seed/mlbb/cards.csv`: `<key>-rare.webp` and `<key>-legendary.webp` (630 × 780, the picture
inside the frame and nothing else), `<key>-light.webp` (315 × 390, see-through, the light that swells on the
legendary), `<key>-taken.webp` (315 × 390, the rare one drained), and `sparks.json`. The frame, the slab, the
words, the foil and the sparks are drawn in `core/cards/PowerCard.tsx`.
