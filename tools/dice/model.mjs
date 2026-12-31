// Turns the die modelled in Blender (model/die.glb; see model/README.md for where it came from) into what
// the app draws: its shape as a small module of numbers, and its three pictures as plain files. Run it
// after the model changes:
//   node model.mjs
// The app does not read .glb files: a loader for them wants a browser's image element, which a phone
// lacks, and reading one would be work at opening time. So the shape is unpacked here, once, into a few
// lists the app hands straight to the graphics chip, and the pictures go the way the other sheets go.
// It needs no packages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..', '..', 'apps', 'mobile');
const glb = readFileSync(join(here, 'model', 'die.glb'));
if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) throw new Error('model/die.glb is not a glTF 2 binary file');
const jsonLength = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8')), bin = glb.subarray(20 + jsonLength + 8);
if (json.extensionsRequired?.length) throw new Error('The model needs ' + json.extensionsRequired.join(', ') + ', which the app cannot read (export without compression)');
if (json.meshes?.length !== 1 || json.meshes[0].primitives.length !== 1) throw new Error('The model must be one mesh with one material');

// A list of numbers from the file: `size` floats (or whole numbers, for the triangles) for each point.
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, READ = { 5126: ['readFloatLE', 4], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4] };
function listOf(n) {
  const a = json.accessors[n], view = json.bufferViews[a.bufferView], size = SIZES[a.type], kind = READ[a.componentType];
  if (!kind || a.sparse) throw new Error('The model stores a list in a way this script does not read (type ' + a.componentType + ')');
  const [read, bytes] = kind, step = view.byteStride ?? size * bytes, from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), out = [];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out.push(bin[read](from + i * step + k * bytes));
  return out;
}
const part = json.meshes[0].primitives[0], need = ['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0'];
for (const name of need) if (part.attributes[name] == null) throw new Error('The model has no ' + name + ' (export with UVs, Normals and Tangents on)');
const position = listOf(part.attributes.POSITION), normal = listOf(part.attributes.NORMAL), tangent = listOf(part.attributes.TANGENT), uv = listOf(part.attributes.TEXCOORD_0), index = listOf(part.indices);
const points = position.length / 3, reach = Math.max(...position.map(Math.abs));
if (points > 65535) throw new Error('The model has too many points');
if (Math.abs(reach - 1) > 0.02) throw new Error('The model must be a 2 by 2 by 2 cube about its middle; this one reaches ' + reach.toFixed(3));

// Whole numbers pack smaller than floats and lose nothing that can be seen: a place to one part in 32,767
// of the die's half width. A picture file starts at its top row and the app's pictures go on the chip
// flipped, as a browser's do, so the place on the picture is counted from the bottom here.
const packed = (Kind, values) => Buffer.from(Kind.from(values).buffer).toString('base64');
const unit = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767), share = (v) => Math.round(Math.max(0, Math.min(1, v)) * 65535);
const shape = {
  position: packed(Int16Array, position.map((v) => unit(v / reach))),
  normal: packed(Int16Array, normal.map(unit)),
  tangent: packed(Int16Array, tangent.map(unit)),
  uv: packed(Uint16Array, uv.map((v, i) => share(i % 2 ? 1 - v : v))),
  index: packed(Uint16Array, index),
};

// The pictures, as the model carries them: its colour, its normal map, and one picture holding how much
// each place is in shadow (red), how rough it is (green) and how much of it is metal (blue).
const material = json.materials[part.material], pbr = material.pbrMetallicRoughness ?? {};
const wanted = { colour: pbr.baseColorTexture, normal: material.normalTexture, orm: pbr.metallicRoughnessTexture };
if (material.occlusionTexture && material.occlusionTexture.index !== wanted.orm?.index) throw new Error('The shadow map must be the red of the roughness picture');
const out = join(app, 'assets', 'dice');
mkdirSync(out, { recursive: true });
const files = {};
for (const [name, use] of Object.entries(wanted)) {
  if (!use) throw new Error('The model has no ' + name + ' picture');
  const image = json.images[json.textures[use.index].source], view = json.bufferViews[image.bufferView];
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png' }[image.mimeType];
  if (!view || !ext) throw new Error('The ' + name + ' picture must be a .jpg or .png inside the file');
  files[name] = 'die-' + name + '.' + ext;
  writeFileSync(join(out, files[name]), bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
}

writeFileSync(join(app, 'src', 'core', 'dice', 'model.ts'), `// Written by tools/dice/model.mjs from tools/dice/model/die.glb. Do not edit: change the model and run it again.

/**
 * The die's shape (${points} points, ${index.length / 3} triangles), as whole numbers in base64: each point's place (three
 * 16-bit numbers, 32,767 being the die's half width), which way its surface faces and which way its picture
 * runs across it (the same, to one), its place on the pictures (two 16-bit shares of the width and of the
 * height, from the bottom), and the triangles as threes of points.
 */
export const DIE_MODEL = {
  points: ${points},
  position: '${shape.position}',
  normal: '${shape.normal}',
  tangent: '${shape.tangent}',
  uv: '${shape.uv}',
  index: '${shape.index}',
} as const;
`);
console.log('The die:', points, 'points,', index.length / 3, 'triangles ->', 'src/core/dice/model.ts;', Object.values(files).join(', '), '-> assets/dice');
