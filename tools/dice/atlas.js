// What a die on the Play table carries, drawn on canvases: the role icons and the letters of a player's name.
// Unlike the Lucky Lives marks these are not baked into the dice's faces: which roles and whose names is
// only known in the app, so each is a small picture laid on a blank face there (engine.ts, "decals").
// A plain script (no imports), loaded by bake.html after draw.js; it adds its files to bakeDice's.
//
// One sheet per set, its three colours three measurements (so it is saved without loss, as a .png):
//   red   how much of the neon tube's light is here (the tube and its glow; a letter is lit all through)
//   green the tube's white-hot core
//   blue  how deep the cut in the face is here
(() => {
  // The app's role icons by name (apps/mobile/src/ui/roleIcons.ts), in the order of ICONS in the app's
  // marks.ts. Their lines are Lucide's (ISC licence), on its 24 grid.
  const ICONS = [
    ['swords', ['m13 19 6-6', 'M14.5 17.5 3.586 6.586A2 2 0 0 1 3 5.172V3h2.172a2 2 0 0 1 1.414.586L17.5 14.5', 'm14.828 6.172 2.586-2.586A2 2 0 0 1 18.828 3H21v2.172a2 2 0 0 1-.586 1.414l-2.586 2.586', 'm16 16 4 4', 'm19 21 2-2', 'm5 14 4 4', 'm5 21-2-2', 'M7.5 16.5 4 20']],
    ['shield', ['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z']],
    ['slice', ['M11 16.586V19a1 1 0 0 1-1 1H2L18.37 3.63a1 1 0 1 1 3 3l-9.663 9.663a1 1 0 0 1-1.414 0L8 14']],
    ['wand-sparkles', ['m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72', 'm14 7 3 3', 'M5 6v4', 'M19 14v4', 'M10 2v2', 'M7 8H3', 'M21 16h-4', 'M11 3H9']],
    ['crosshair', ['M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0', 'M22 12h-4', 'M6 12H2', 'M12 6V2', 'M12 22v-4']],
    ['heart-plus', ['m14.479 19.374-.971.939a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5a5.2 5.2 0 0 1-.219 1.49', 'M15 15h6', 'M18 12v6']],
    ['circle-dot', ['M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0', 'M13 12a1 1 0 1 1-2 0a1 1 0 1 1 2 0']],
  ];
  // The letters a name can be written in: Bebas Neue's capitals and figures. Their order is LETTERS in marks.ts.
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  // An icon's cell is a whole face, 256 pixels; a letter is drawn 128 pixels to the em in a cell with room for its glow.
  const ICON = { cell: 256, cols: 4, rows: 2 };
  const LETTER = { em: 128, pad: 14, w: 112, h: 120, cols: 6, rows: 6 };

  const layer = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.shadowColor = '#fff'; return g; };
  // Three grey layers into one picture's red, green and blue.
  const merge = (r, g, b) => {
    const w = r.canvas.width, h = r.canvas.height, out = document.createElement('canvas'); out.width = w; out.height = h;
    const o = out.getContext('2d'), px = o.createImageData(w, h), R = r.getImageData(0, 0, w, h).data, G = g.getImageData(0, 0, w, h).data, B = b.getImageData(0, 0, w, h).data;
    for (let i = 0; i < px.data.length; i += 4) { px.data[i] = R[i]; px.data[i + 1] = G[i]; px.data[i + 2] = B[i]; px.data[i + 3] = 255; }
    o.putImageData(px, 0, 0);
    return out.toDataURL('image/png').split(',')[1];
  };
  // One mark in all three layers. `stroke(g)` draws its line at the width and blur the layer is set to;
  // k is how many pixels here stand for one of the 1024 a face is drawn in (the widths are the lives marks').
  const mark = (glow, core, cut, k, fine, stroke) => {
    const tube = 19 * fine * k;
    glow.lineWidth = tube; glow.shadowBlur = 15 * k; stroke(glow); glow.shadowBlur = 5 * k; stroke(glow); glow.shadowBlur = 0;
    core.lineWidth = (fine < 1 ? 6.5 : 5.5) * fine * k; stroke(core);
    cut.lineWidth = 42 * fine * k; cut.filter = 'blur(' + (1.2 * k).toFixed(2) + 'px)'; stroke(cut); cut.filter = 'none';
  };

  function icons() {
    const w = ICON.cell * ICON.cols, h = ICON.cell * ICON.rows, layers = [layer(w, h), layer(w, h), layer(w, h)], k = ICON.cell / 1024, s = 24.5 * k;
    ICONS.forEach(([, lines], i) => {
      const x = (i % ICON.cols) * ICON.cell, y = Math.floor(i / ICON.cols) * ICON.cell, path = new Path2D();
      for (const d of lines) path.addPath(new Path2D(d));
      const draw = (g) => { const lw = g.lineWidth; g.save(); g.beginPath(); g.rect(x, y, ICON.cell, ICON.cell); g.clip(); g.translate(x + ICON.cell / 2 - 12 * s, y + ICON.cell / 2 - 12 * s); g.scale(s, s); g.lineWidth = lw / s; g.stroke(path); g.restore(); };
      // Half as thick again as a lives mark: an icon is seen small, on a die far off.
      mark(...layers, k, 1.45, draw);
    });
    return merge(...layers);
  }

  function letters() {
    const w = LETTER.w * LETTER.cols, h = LETTER.h * LETTER.rows, layers = [layer(w, h), layer(w, h), layer(w, h)];
    // A name is set about 300 of a face's 1024 to the em; here it is 128, so the lines are thinner by that much.
    const k = LETTER.em / 300;
    [...LETTERS].forEach((ch, i) => {
      const x = (i % LETTER.cols) * LETTER.w, y = Math.floor(i / LETTER.cols) * LETTER.h;
      const write = (g, how) => { g.save(); g.beginPath(); g.rect(x, y, LETTER.w, LETTER.h); g.clip(); g.font = '400 ' + LETTER.em + 'px "Bebas Neue"'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g[how](ch, x + LETTER.pad, y + LETTER.pad + LETTER.em * 0.7); g.restore(); };
      // A letter is solid, not a tube bent round its outline (owner 2026-12-31: the names were "really hard to
      // read"): the whole letter glows, its stems hot down their middles, in a bed cut a little wider than itself.
      const [glow, core, cut] = layers;
      glow.shadowBlur = 11 * k; write(glow, 'fillText'); glow.shadowBlur = 4 * k; write(glow, 'fillText'); glow.shadowBlur = 0;
      write(core, 'fillText'); core.strokeStyle = '#000'; core.lineWidth = 9 * k; write(core, 'strokeText'); core.strokeStyle = '#fff';
      cut.filter = 'blur(' + (1.2 * k).toFixed(2) + 'px)'; cut.lineWidth = 14 * k; write(cut, 'fillText'); write(cut, 'strokeText'); cut.filter = 'none';
    });
    return merge(...layers);
  }

  const dice = window.bakeDice;
  window.bakeDice = async () => {
    const files = await dice();
    await document.fonts.load('400 ' + LETTER.em + 'px "Bebas Neue"');
    files['icons.png'] = icons();
    files['letters.png'] = letters();
    return files;
  };
})();
