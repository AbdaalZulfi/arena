# Border studio

Designs Arena's animated borders and exports them as images the app shows over a face.

- **The box:** a border image is `BOX` (1.36) times the face's diameter; nothing is drawn outside it, so a border never spills onto the page. The face is the clear centre circle.
- **A theme** (`themes/<id>.js`) draws one moment of its loop: `draw(ctx, t, { gem })` with `t` in [0, 1). Everything that moves repeats a whole number of times per loop, so the loop never jumps. `inner(ctx, t)` paints the circle behind the initials for a player without a photo.
- **Look at one live:** open `studio.html?theme=phoenix` in a browser (`&inner=1` for the initials version).
- **One frame, fast:** `node still.mjs phoenix 0.13 [0|1]` → `out/phoenix-still.png`.
- **Export:** `node render.mjs phoenix` → `out/phoenix/`:
  - `phoenix.webp`: the animated border, transparent centre
  - `phoenix-initials.webp`: with the inner circle painted
  - `phoenix.png`: a still frame for small faces (lists don't animate)
  - `phoenix-preview.mp4`, `phoenix-initials-preview.mp4`: over a face, to judge on a phone

Setup: `npm install` here, then `npx playwright install chromium` (headless Chrome). ffmpeg comes with `ffmpeg-static`.
