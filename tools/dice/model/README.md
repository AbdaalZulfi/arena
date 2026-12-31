# The die

`die.glb` is a die the owner is trying beside the app's own (Settings, "Try the Blender dice"; the Play tab
and the Lucky Lives roll keep the block built in code): dark worn stone with a thin dull iron frame round each face, broken
edges, flat-cut corners with small iron plates, and a clean flat square in the middle of every face for
the app to lay its marks on. A friend of the owner made it in Blender for Arena (2026-12-31), from the
brief the owner sent them.

- 1,202 triangles, one mesh (`Die`), one material, 2 × 2 × 2 units about its middle, nothing sticking out
  of the cube. The clean square is 73% of a face's width and is the face's highest part.
- Three pictures at 1024: colour, normal map (green up), and one holding shadow (red), roughness (green)
  and metal (blue). The iron is about 45% metal on purpose: the app has no room to reflect, and full metal
  would come out almost black.
- No compression and no extensions, so `model.mjs` can read it with nothing installed.

**Origin, in the maker's words:** made from scratch for Arena in Blender, with a script written with the
help of AI (Claude). Nothing was taken from a game, an asset pack or another site.

The Blender file (with the high-poly version the pictures were baked from), the pictures at 2048 and the
turntable are not kept here: they are large, and the owner has them.

A new or changed model goes in as `die.glb`; then run `node model.mjs` in the folder above. It must stay
a cube that the recorded throws fit: the same size, flat faces, nothing far outside the box.
