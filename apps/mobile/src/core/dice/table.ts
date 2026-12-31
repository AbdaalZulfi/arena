import * as THREE from 'three';

/**
 * The dice table (owner 2026-12-31: "the table design is much better"; no reflection): matte dark stone
 * under one pool of light, with the arena ring and the Arena swords engraved in it, fading out into the
 * dark so no screen sees an edge. It knows nothing of what the dice carry, so any dice can stand on it
 * (Lucky Lives today; the Play tab's dice next).
 *
 * It is one surface drawn once, and everything on it is worked out as that one surface is drawn:
 * - the stone is a baked picture (tools/dice, `table.jpg`) covering the middle TABLE_SPAN units;
 * - the ring is a second baked picture (`ring.jpg`, white on black) looked up twice, once as a pale line
 *   and once a hair to one side as its shadow, which is what makes a line read as cut into the stone;
 * - shadows come from one small picture of where the dice block the key light, drawn each frame
 *   (`shadows`), in place of a shadow map every pixel of the table would read dozens of times;
 * - each die throws a soft pool of its own colour on the stone under it (`pool`): three numbers a die,
 *   added as the stone is drawn. No extra surface, no blending.
 *
 * The scene it goes in must have its key light as the first of its directional lights.
 */
export const TABLE_SPAN = 18, RING_SPAN = 4.715, RING_AT = -0.6;
const REACH = 120, DARK = 0x05070d;

export interface Table {
  /** The stone itself; add it to the scene. */
  floor: THREE.Mesh;
  /** Once a frame, before the scene is drawn: where these bodies block the key light. */
  shadows: (renderer: THREE.WebGLRenderer, bodies: THREE.Object3D[]) => void;
  /** The light body `n` throws under itself: where it is, its colour and how brightly its mark glows (0 for none). */
  pool: (n: number, at: THREE.Vector3, colour: THREE.ColorRepresentation, level: number) => void;
}

export function makeTable(opts: {
  stone: THREE.Texture;
  ring: THREE.Texture;
  /** The key light, which is the one that casts the shadows. */
  key: THREE.DirectionalLight;
  /** The shape of one body that stands on the table (positions only), and how many there are. */
  solid: THREE.BufferAttribute;
  count: number;
}): Table {
  const { count } = opts;
  // Where the bodies block the key light: drawn plain white, as the light sees them, into a small picture.
  const shade = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: false });
  const shadeScene = new THREE.Scene(), shadeCam = new THREE.OrthographicCamera(-5.5, 5.5, 5.5, -5.5, 1, 40);
  shadeCam.position.copy(opts.key.position).normalize().multiplyScalar(16);
  shadeCam.lookAt(0, 0, 0);
  shadeCam.updateMatrixWorld();
  const solid = new THREE.BufferGeometry();
  solid.setAttribute('position', opts.solid);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
  const blockers = Array.from({ length: count }, () => { const m = new THREE.Mesh(solid, white); m.frustumCulled = false; shadeScene.add(m); return m; });
  const toShade = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(shadeCam.projectionMatrix).multiply(shadeCam.matrixWorldInverse);

  // The stone runs on far past its picture and fades into the dark.
  opts.stone.repeat.setScalar(REACH / TABLE_SPAN);
  opts.stone.offset.setScalar(0.5 - (0.5 * REACH) / TABLE_SPAN);
  const poolAt = Array.from({ length: count }, () => new THREE.Vector3(0, 0, 1)), poolGlow = Array.from({ length: count }, () => new THREE.Color(0x000000));
  const looks = {
    tShade: { value: shade.texture }, uShade: { value: toShade }, uEdge: { value: new THREE.Color(DARK) },
    tRing: { value: opts.ring }, uLine: { value: new THREE.Color(0x9db8ff).multiplyScalar(0.5) },
    uPoolAt: { value: poolAt }, uPoolGlow: { value: poolGlow },
  };
  const stone = new THREE.MeshStandardMaterial({ map: opts.stone, color: 0xd9d9d9, metalness: 0, roughness: 1 });
  stone.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, looks);
    shader.vertexShader = 'varying vec3 vAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = `uniform sampler2D tShade;\nuniform mat4 uShade;\nuniform vec3 uEdge;\nuniform sampler2D tRing;\nuniform vec3 uLine;\nuniform vec3 uPoolAt[ ${count} ];\nuniform vec3 uPoolGlow[ ${count} ];\nvarying vec3 vAt;\n` + shader.fragmentShader
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        // Past the picture of the pool the stone is plain dark.
        'vec2 past = abs( vMapUv - 0.5 );',
        'diffuseColor.rgb = mix( diffuseColor.rgb, uEdge, smoothstep( 0.4, 0.5, max( past.x, past.y ) ) );',
        // The ring, cut into the stone: its shadow a hair to one side, then the pale line itself.
        `vec2 ringAt = vec2( vAt.x / ${RING_SPAN.toFixed(3)} + 0.5, 0.5 - ( vAt.z - ( ${RING_AT.toFixed(3)} ) ) / ${RING_SPAN.toFixed(3)} );`,
        'diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.55 * texture2D( tRing, ringAt + vec2( 0.003, - 0.003 ) ).r ), uLine, 0.3 * texture2D( tRing, ringAt ).r );',
      ].join('\n'))
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        // Each body's own colour on the stone under it: bright at the middle, gone at the pool's edge.
        `for ( int i = 0; i < ${count}; i ++ ) {`,
        '\tfloat away = distance( vAt.xz, uPoolAt[ i ].xy ) / uPoolAt[ i ].z;',
        '\ttotalEmissiveRadiance += uPoolGlow[ i ] * ( away < 0.35 ? mix( 0.9, 0.3, away / 0.35 ) : 0.3 * max( 0.0, 1.0 - ( away - 0.35 ) / 0.65 ) );',
        '}',
      ].join('\n'))
      .replace('#include <lights_fragment_begin>', [
        'vec2 shadeAt = ( uShade * vec4( vAt, 1.0 ) ).xy;',
        'float apart = 0.75 / 512.0;',
        'float dieLit = 1.0 - 0.25 * ( texture2D( tShade, shadeAt + vec2( apart, apart * 0.4 ) ).r + texture2D( tShade, shadeAt + vec2( - apart * 0.4, apart ) ).r + texture2D( tShade, shadeAt + vec2( - apart, - apart * 0.4 ) ).r + texture2D( tShade, shadeAt + vec2( apart * 0.4, - apart ) ).r );',
        // The key light is the first of those that shine from afar.
        THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= dieLit;'),
      ].join('\n'))
      .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( 14.0, 30.0, length( vAt.xz ) ) );');
  };
  stone.customProgramCacheKey = () => 'table' + count;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(REACH, REACH), stone);
  floor.rotation.x = -Math.PI / 2;

  return {
    floor,
    shadows: (renderer, bodies) => {
      for (let n = 0; n < count; n++) { blockers[n]!.position.copy(bodies[n]!.position); blockers[n]!.quaternion.copy(bodies[n]!.quaternion); }
      renderer.setRenderTarget(shade); renderer.setClearColor(0x000000, 1);
      renderer.render(shadeScene, shadeCam);
      renderer.setRenderTarget(null);
    },
    // Wider and fainter the higher the body hangs.
    pool: (n, at, colour, level) => {
      poolAt[n]!.set(at.x, at.z, 1.1 + at.y * 0.55);
      poolGlow[n]!.set(colour).multiplyScalar(0.6 * Math.min(0.6, (level * 0.34) / (1 + at.y * 0.9)));
    },
  };
}
