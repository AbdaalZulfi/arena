import { memo, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { parse, SvgAst, SvgXml } from 'react-native-svg';

import { emblemBody } from '@/src/core/cards/emblems';
import { outline } from '@/src/core/cards/outline';
import { fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A power card (PLAN.md 3.9). One design at every size: laid out at 220 × 350 and scaled to `width`.
 * Owner decisions 2026-12-31 (the "poster" card): the frame is the kind's own colour again, the picture
 * takes the whole card, the name lies large along a slanted dark slab that holds the words, the kind is
 * its sign lying faint behind the words in one pale colour, and the title is fine print on the bottom
 * edge. Rarity is three levels, told only by the picture's light: standard, a silver sheen; epic, the
 * kind's colour and sparkles; legendary, gold and more sparkles. `light` (-1..1, further for a sweep)
 * moves the foil and the gleam; `twinkle` (0..1) the sparkles. Without them the card is still.
 */
export interface CardFace {
  key: string;
  name: string;
  kind: string;
  rarity: string;
  title: string;
  description: string;
}

export const KIND_COLOURS: Record<string, { light: string; mid: string; dark: string; ink: string; label: string }> = {
  luck: { light: '#E9D5FF', mid: '#A855F7', dark: '#4C1D95', ink: '#C084FC', label: 'Luck' },
  rival: { light: '#FECACA', mid: '#EF4444', dark: '#7F1D1D', ink: '#F87171', label: 'Rival' },
  role: { light: '#A7F3D0', mid: '#10B981', dark: '#064E3B', ink: '#34D399', label: 'Rule' },
  guard: { light: '#BFDBFE', mid: '#3B82F6', dark: '#1E3A8A', ink: '#60A5FA', label: 'Guard' },
};

/** 220 wide since 2026-12-31 (owner: "the width of the card needs to be less"); it was 228. */
const W = 220;
const H = 350;
/** Height over width; slimmer than a Yu-Gi-Oh card's 59 × 86 mm. */
export const CARD_RATIO = H / W;
/** The frame's width, and the picture inside it. */
const FRAME = 5;
const IW = W - FRAME * 2;
const IH = H - FRAME * 2;
/** The slab's edge drops this much from right to left, and the name lies along it at that angle. */
const SLANT = 24;
const TILT = -(Math.atan(SLANT / IW) * 180) / Math.PI;
const SLAB = '#0B1120';

const sparklePath = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 10})" d="M5 0C5.4 3.6 6.4 4.6 10 5 6.4 5.4 5.4 6.4 5 10 4.6 6.4 3.6 5.4 0 5 3.6 4.6 4.6 3.6 5 0Z" fill="${fill}"/>`;

type Palette = { light: string; mid: string; dark: string };

/** A taken card's colours in the library: none (owner 2026-12-30: "Stamped", drained of colour and shine). */
const DRAINED: Palette = { light: '#D1D5DB', mid: '#6B7280', dark: '#1F2937' };

/** Where the emblem stands and how big it is: higher and smaller on a card with many words, whose slab is taller. */
function emblemSpot(card: CardFace): { cy: number; e: number } {
  const extra = Math.max(0, Math.ceil(card.description.length / 33) - 3);
  return { cy: 104 - extra * 9, e: 132 - extra * 8 };
}

/**
 * The picture, the whole card inside the frame: a glow, light rays and rings from the emblem, the emblem
 * large and glowing with a faint echo of itself behind. Markup without the svg element, on IW × IH.
 * `detail`: 2 is the card looked at, everything; 1 a card in a list, without the two faintest layers over the
 * whole card (the dots, the darkened corners), which a phone would paint in full for every card that scrolls
 * by; 0 a card a few millimetres wide, without the echo either.
 */
function sceneBody(card: CardFace, uid: string, m: Palette, detail: 0 | 1 | 2 = 2): string {
  const cx = IW / 2;
  const { cy, e } = emblemSpot(card);
  // The rays as two shapes (the dark ones, the light ones), not a shape a ray: the picture is the whole card
  // now, three times what the old picture box was, and a phone paints every shape of it.
  const rays = ['', ''];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.13;
    const d = 0.055;
    const r = 460;
    rays[i % 2] += `M0 0L${(Math.cos(a - d) * r).toFixed(1)} ${(Math.sin(a - d) * r).toFixed(1)}L${(Math.cos(a + d) * r).toFixed(1)} ${(Math.sin(a + d) * r).toFixed(1)}Z`;
  }
  const at = (k: number) => `translate(${cx - (e * k) / 2} ${cy - (e * k) / 2}) scale(${(e * k) / 48})`;
  return `<defs>
${detail === 2 ? `<pattern id="dt${uid}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1" fill="${m.dark}" opacity="0.8"/></pattern>` : ''}
<radialGradient id="gl${uid}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${(e * 1.7).toFixed(1)}"><stop offset="0" stop-color="${m.mid}" stop-opacity="0.55"/><stop offset="0.42" stop-color="${m.dark}" stop-opacity="0.6"/><stop offset="1" stop-color="#070B16" stop-opacity="0"/></radialGradient>
<radialGradient id="vg${uid}" cx="50%" cy="42%" r="78%"><stop offset="0.5" stop-color="#05070D" stop-opacity="0"/><stop offset="1" stop-color="#05070D" stop-opacity="0.8"/></radialGradient>
</defs>
<rect width="${IW}" height="${IH}" fill="#070B16"/>
${detail === 2 ? `<rect width="${IW}" height="${IH}" fill="url(#dt${uid})"/>` : ''}
<g transform="translate(${cx} ${cy})"><path d="${rays[0]}" fill="${m.mid}" opacity="0.17"/><path d="${rays[1]}" fill="${m.dark}" opacity="0.55"/></g>
<rect width="${IW}" height="${IH}" fill="url(#gl${uid})"/>
${detail > 0 ? `<g transform="${at(2.5)}" opacity="0.09">${emblemBody(card.key, m.light, 1.1)}</g>` : ''}
<circle cx="${cx}" cy="${cy}" r="${(e * 0.62).toFixed(1)}" fill="none" stroke="${m.mid}" stroke-opacity="0.4" stroke-width="1"/>
<circle cx="${cx}" cy="${cy}" r="${(e * 0.71).toFixed(1)}" fill="none" stroke="${m.light}" stroke-opacity="0.2" stroke-width="1" stroke-dasharray="1.5 5"/>
<circle cx="${cx}" cy="${cy}" r="${(e * 0.98).toFixed(1)}" fill="none" stroke="${m.mid}" stroke-opacity="0.16" stroke-width="1"/>
<g transform="${at(1)}" opacity="0.28">${emblemBody(card.key, m.mid, 7)}</g>
<g transform="${at(1)}" opacity="0.5">${emblemBody(card.key, m.mid, 4)}</g>
<g transform="${at(1)}">${emblemBody(card.key, m.light)}</g>
${detail === 2 ? `<rect width="${IW}" height="${IH}" fill="url(#vg${uid})"/>` : ''}`;
}

function sceneXml(card: CardFace, uid: string, m: Palette = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!): string {
  return `<svg width="${IW}" height="${IH}" viewBox="0 0 ${IW} ${IH}">${sceneBody(card, uid, m)}</svg>`;
}

/** Diagonal etched lines across a w × h layer (the foil's grain). */
function etched(w: number, h: number, colour: string, opacity: number, apart = 6): string {
  let d = '';
  for (let x = -h; x < w + h; x += apart) d += `M${x} 0L${x - h * 0.55} ${h}`;
  return `<path d="${d}" stroke="${colour}" stroke-width="0.8" stroke-opacity="${opacity}" fill="none"/>`;
}

/** Metal foils by rarity (user decision 2026-12-17: no rainbow): rare silver, epic the kind's own colour, legendary gold. */
const METAL: Record<string, (m: { light: string; mid: string }) => { grain: string; grainA: number; band: string; core: string; bandA: number; tint?: string }> = {
  rare: () => ({ grain: '#E5E7EB', grainA: 0.1, band: '#E5E7EB', core: '#FFFFFF', bandA: 0.42 }),
  epic: (m) => ({ grain: m.light, grainA: 0.12, band: m.mid, core: m.light, bandA: 0.5 }),
  legendary: () => ({ grain: '#FCD34D', grainA: 0.17, band: '#F59E0B', core: '#FEF3C7', bandA: 0.62, tint: '#F59E0B' }),
  ghost: () => ({ grain: '#F8FAFC', grainA: 0.16, band: '#E0F2FE', core: '#FFFFFF', bandA: 0.6, tint: '#E2E8F0' }),
};

/**
 * A card's finish: one of three levels (owner 2026-12-30: "maximum of 3 rarity types"; a card is won with
 * its title either way, so rarity is only how fancy the art is). Common and rare are one level, standard,
 * with the silver sheen; ghost (Challenge) is legendary.
 */
export function finishOf(card: Pick<CardFace, 'rarity'>): string {
  return card.rarity === 'common' ? 'rare' : card.rarity === 'ghost' ? 'legendary' : card.rarity;
}

/** The name's drawing: as wide as the picture, tall enough for the name to climb to the right. */
const NAME_H = 90;
/** Where the name's baseline starts in that drawing, and how far under the slab's top-left it sits. */
const NAME_AT = { x: 10, y: 78, under: 15 };

/**
 * The name as outlines, not SVG text: a phone's text engine may place SVG text letter by letter, badly (see
 * `outline`). Large and white along the slab's slanted edge, with a dark shadow so it reads on any picture;
 * a long name is set smaller so it keeps clear of the card's right edge.
 */
function nameXml(card: CardFace, fill = '#F9FAFB'): string {
  // A step down from 50 and the full width (owner 2026-12-31: "dial down the title... decrease the fonts a bit").
  const room = (IW - 20) * 0.85;
  let size = 42;
  let line = outline(card.name, size, { x: NAME_AT.x, y: NAME_AT.y, letterSpacing: 1 });
  if (line.width > room) {
    size = Math.floor((size * room) / line.width);
    line = outline(card.name, size, { x: NAME_AT.x, y: NAME_AT.y, letterSpacing: 1 });
  }
  return `<svg width="${IW}" height="${NAME_H}" viewBox="0 0 ${IW} ${NAME_H}"><g transform="rotate(${TILT.toFixed(2)} ${NAME_AT.x} ${NAME_AT.y})"><path d="${line.d}" fill="none" stroke="#05070D" stroke-opacity="0.22" stroke-width="4" stroke-linejoin="round"/><path d="${line.d}" transform="translate(0 2)" fill="#05070D"/><path d="${line.d}" fill="${fill}"/></g></svg>`;
}

const dot = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const solid = (d: string): string => `<path fill-rule="evenodd" d="${d}"/>`;
const PAN = solid('M4 6L7.4 14.4H.6ZM4 8.7L2 13.5H6Z') + solid('M.4 14.4H7.6A3.6 3 0 0 1 .4 14.4Z');
/**
 * The four kinds' signs on a 24 × 24 grid, each a solid shape with its details cut out (owner 2026-12-31: he
 * hated the old clover, sword, arrows and shield; he picked these): a horseshoe, a dagger, the scales, a tower.
 */
const SIGNS: Record<string, string> = {
  luck: solid('M2.4 2.5H7.6V12.4A4.4 4.4 0 0 0 16.4 12.4V2.5H21.6V5H20.8V12.4A8.8 8.8 0 0 1 3.2 12.4V5H2.4Z' + [[5.4, 7.8], [5.4, 12.4], [7.33, 17.07], [12, 19], [16.67, 17.07], [18.6, 12.4], [18.6, 7.8]].map(([x, y]) => dot(x!, y!, 0.75)).join('')),
  rival: solid(dot(12, 2.5, 1.7)) + solid('M11 4h2v4h-2Z') + solid('M4.2 7.2Q8 8.6 12 8.6Q16 8.6 19.8 7.2L20.4 9Q16 10.6 12 10.6Q8 10.6 3.6 9Z') + solid('M9.5 10.4h5L13.7 18.6 12 23.2 10.3 18.6ZM11.7 11.8h.6v6.4h-.6Z'),
  role: solid('M12 .6L13.5 2.4 12 4.2 10.5 2.4Z') + solid('M2.6 5.4Q12 3.4 21.4 5.4V7Q12 5 2.6 7Z') + solid('M11.2 4.4h1.6V20.4h-1.6Z') + solid('M7.2 22.8L8.6 20.2h6.8L16.8 22.8Z') + PAN + `<g transform="translate(16 0)">${PAN}</g>`,
  guard: solid('M5 1.5H8V4H10.5V1.5H13.5V4H16V1.5H19V7.6L17.4 9.2V19.4L20 22.6H4L6.6 19.4V9.2L5 7.6ZM10.2 22.6V17A1.8 1.8 0 0 1 13.8 17V22.6ZM11.4 10.8h1.2v3.4h-1.2Z'),
};
const MARK = 96;

/**
 * The kind's sign, large, to lie faint behind the words (owner 2026-12-31: "the watermark of the type", in one
 * colour on every card, not the kind's own). The faintness is the view's opacity, so the sign's overlapping
 * parts don't show through each other.
 */
function markXml(kind: string): string {
  return `<svg width="${MARK}" height="${MARK}" viewBox="0 0 24 24"><g fill="#CBD5E1">${SIGNS[kind] ?? SIGNS.luck!}</g></svg>`;
}

/** The top of the slab: its slanted edge, with a line of the kind's colour along it. Two points taller than the slant, to lap under the words. */
function wedgeXml(m: Palette): string {
  return `<svg width="${IW}" height="${SLANT + 2}" viewBox="0 0 ${IW} ${SLANT + 2}"><path d="M0 ${SLANT}L${IW} 0V${SLANT + 2}H0Z" fill="${SLAB}"/><path d="M0 ${SLANT}L${IW} 0" fill="none" stroke="${m.mid}" stroke-width="1.5"/></svg>`;
}

/** A rarity's foil colours for a kind, or null for a card with none. */
function metalOf(rarity: string, kind: string) {
  const metal = METAL[rarity];
  return metal ? metal(KIND_COLOURS[kind] ?? KIND_COLOURS.luck!) : null;
}

/**
 * The foil's etched grain (and its tint), lying still over the whole picture. It used to be part of the
 * sliding band's layer, so when the light swung far the lines slid off with it and stopped short across the
 * card (owner 2026-12-31: "the diagonal lines, they get cut off"). Null for a card with no foil.
 */
function grainXml(rarity: string, kind: string): string | null {
  const f = metalOf(rarity, kind);
  if (!f) return null;
  const tint = f.tint ? `<rect width="${IW}" height="${IH}" fill="${f.tint}" opacity="${rarity === 'ghost' ? 0.2 : 0.08}"/>` : '';
  return `<svg width="${IW}" height="${IH}" viewBox="0 0 ${IW} ${IH}">${tint}${etched(IW, IH, f.grain, f.grainA * 0.8)}</svg>`;
}

/**
 * The foil's bright band, which catches the light: a layer twice the picture's width so it can slide, clear
 * but for the band in its middle. Null for a card with no foil (only the gleam).
 */
function foilXml(rarity: string, kind: string, uid: string): string | null {
  const f = metalOf(rarity, kind);
  if (!f) return null;
  const fw = IW * 2;
  const wide = rarity === 'legendary' || rarity === 'ghost' ? 0.2 : 0.14;
  const a = f.bandA * 0.75;
  const stop = (o: number, c: string, alpha: number) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${alpha}"/>`;
  const band = `<linearGradient id="f${uid}" x1="0" y1="0" x2="1" y2="0.3">${stop(0.5 - wide, f.band, 0)}${stop(0.5 - wide / 3, f.band, a * 0.6)}${stop(0.5, f.core, a)}${stop(0.5 + wide / 3, f.band, a * 0.6)}${stop(0.5 + wide, f.band, 0)}</linearGradient>`;
  return `<svg width="${fw}" height="${IH}" viewBox="0 0 ${fw} ${IH}"><defs>${band}</defs><rect width="${fw}" height="${IH}" fill="url(#f${uid})"/></svg>`;
}

/** The same foil where the light usually rests, still, as markup on IW × IH: for the one-drawing face of a small card. */
function stillFoil(rarity: string, kind: string, uid: string, detail: 0 | 1 | 2): string {
  const f = metalOf(rarity, kind);
  if (!f) return '';
  const a = f.bandA * 0.75;
  const stop = (o: number, c: string, alpha: number) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${alpha}"/>`;
  return `<defs><linearGradient id="fb${uid}" x1="0" y1="0" x2="1" y2="0.62">${stop(0.3, f.band, 0)}${stop(0.4, f.band, a * 0.55)}${stop(0.44, f.core, a)}${stop(0.48, f.band, a * 0.55)}${stop(0.6, f.band, 0)}</linearGradient></defs>${f.tint ? `<rect width="${IW}" height="${IH}" fill="${f.tint}" opacity="0.07"/>` : ''}${detail > 0 ? etched(IW, IH, f.grain, f.grainA, 12) : ''}<rect width="${IW}" height="${IH}" fill="url(#fb${uid})"/>`;
}

/** Two sets of sparkles over the picture (epic, legendary) that twinkle in turn; they keep clear of the emblem. */
function sparklesXml(rarity: string, kind: string, set: 0 | 1): string | null {
  const m = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!;
  const epic: [number, number, number][][] = [[[30, 30, 12], [182, 150, 9]], [[170, 36, 8], [40, 160, 7]]];
  const legendary: [number, number, number][][] = [
    [[26, 26, 14], [186, 44, 10], [52, 170, 8], [150, 186, 7]],
    [[176, 140, 14], [108, 14, 7], [198, 96, 7], [18, 104, 8]],
  ];
  const list = rarity === 'epic' ? epic[set] : rarity === 'legendary' || rarity === 'ghost' ? legendary[set] : null;
  if (!list) return null;
  const tone = rarity === 'legendary' ? '#FCD34D' : rarity === 'ghost' ? '#E0F2FE' : m.light;
  const body = list.map(([x, y, sz], i) => sparklePath(x, y, sz, i % 2 ? tone : '#FFFFFF')).join('');
  return `<svg width="${IW}" height="${IH}" viewBox="0 0 ${IW} ${IH}">${body}</svg>`;
}

/** The gleam that crosses the whole card, twice its width; stronger the rarer the card. */
function glareXml(rarity: string, uid: string): string {
  const a = rarity === 'legendary' || rarity === 'ghost' ? 0.3 : rarity === 'epic' ? 0.22 : rarity === 'rare' ? 0.17 : 0.13;
  return `<svg width="${W * 2}" height="${H}" viewBox="0 0 ${W * 2} ${H}"><defs><linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="0.5"><stop offset="0.4" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.48" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset="0.52" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs><rect width="${W * 2}" height="${H}" fill="url(#g${uid})"/></svg>`;
}

/** The card's outer corner: square, with the edge just taken off (owner 2026-12-30). */
const CORNER = 2;

/** The frame's metal: the kind's own colour, light where the light falls (owner 2026-12-31: the steel frame was "a bit bland"). */
const frameDefs = (uid: string, m: Palette): string =>
  `<linearGradient id="ed${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.light}"/><stop offset="0.38" stop-color="${m.mid}"/><stop offset="1" stop-color="${m.dark}"/></linearGradient>`;

/** The frame alone, for the card that moves: everything else is laid over it. */
function edgeXml(uid: string, m: Palette): string {
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${frameDefs(uid, m)}</defs><rect width="${W}" height="${H}" rx="${CORNER}" fill="url(#ed${uid})"/></svg>`;
}

/**
 * A small card's whole face under its words, as one drawing: the picture, the foil at rest, and the frame
 * laid over them as a ring, which also trims whatever of the picture runs past its edge.
 */
function faceXml(card: CardFace, uid: string, m: Palette, foil: boolean, detail: 0 | 1): string {
  const ring = `M0 0H${W}V${H}H0ZM${FRAME} ${FRAME}V${H - FRAME}H${W - FRAME}V${FRAME}Z`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${frameDefs(uid, m)}</defs><g transform="translate(${FRAME} ${FRAME})">${sceneBody(card, uid, m, detail)}${foil ? stillFoil(finishOf(card), card.kind, uid, detail) : ''}</g><path fill-rule="evenodd" d="${ring}" fill="url(#ed${uid})"/></svg>`;
}

/** Where the "Taken" stamp and the crown lie on the card's 220 × 350: each is a small drawing of its own, not a picture the size of the card. */
const STAMP = { x: 24, y: 68, w: 172, h: 100 };
const CROWN = { x: W - 48, y: 14, size: 32.4 };

/** "Taken", struck across a taken card's picture at a slant, clear of the name (the shade over the card is a plain view). */
function stampXml(): string {
  return `<svg width="${STAMP.w}" height="${STAMP.h}" viewBox="${STAMP.x} ${STAMP.y} ${STAMP.w} ${STAMP.h}"><g transform="rotate(-14 110 118)"><rect x="36" y="91" width="148" height="54" rx="2" fill="#111827" fill-opacity="0.6" stroke="#F9FAFB" stroke-width="2"/><rect x="40.5" y="95.500" width="139" height="45" rx="1" fill="none" stroke="#F9FAFB" stroke-width="1"/><path d="${outline('TAKEN', 40, { x: 112, y: 132.5, anchor: 'middle', letterSpacing: 4 }).d}" fill="#F9FAFB"/></g></svg>`;
}

/**
 * On a card of yours in the library (owner 2026-12-30: no "Yours" tag; "a crown watermark"): a faint steel crown
 * in the picture's top corner (the space under the words now holds the kind's sign). Not amber: amber is the winner's.
 */
function crownXml(): string {
  return `<svg width="${CROWN.size}" height="${CROWN.size}" viewBox="0 0 24 24"><g fill="#E5E7EB" fill-opacity="0.16" stroke="#E5E7EB" stroke-opacity="0.5" stroke-width="0.6" stroke-linejoin="round"><path d="M3 17.5L1.500 6.500l5.700 4.300L12 3l4.800 7.800 5.700-4.300L21 17.500z"/><path d="M3.300 19.300h17.400v2.200H3.300z"/></g></svg>`;
}

/** Scales a 220 × 350 layout to `width`, clipped to the card's corners. */
function Scaled({ width, children }: { width: number; children: React.ReactNode }) {
  const s = width / W;
  return (
    <View style={{ width, height: width * CARD_RATIO, borderRadius: CORNER * s, overflow: 'hidden' }}>
      <View style={[styles.base, { transform: [{ scale: s }], transformOrigin: 'top left' }]}>{children}</View>
    </View>
  );
}

/** The gleam across the card, moved by the light. */
function Glare({ xml, light, lit }: { xml: string; light: SharedValue<number>; lit?: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: lit ? lit.value : 1, transform: [{ translateX: -W / 2 - light.value * W * 0.62 }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.glare, style]}>
      <SvgXml xml={xml} width={W * 2} height={H} />
    </Animated.View>
  );
}

export function PowerCard({ card, width = W, light, twinkle, dead }: {
  card: CardFace;
  width?: number;
  light?: SharedValue<number>;
  twinkle?: SharedValue<number>;
  /** 0 to 1 as the card is destroyed (owner 2026-12-18): its foil, sparkles and gleam go out with it. */
  dead?: SharedValue<number>;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const still = useSharedValue<number>(0.3);
  const half = useSharedValue<number>(0.5);
  const alive = useSharedValue<number>(0);
  const l = light ?? still;
  const t = twinkle ?? half;
  const d = dead ?? alive;
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;
  const finish = finishOf(card);
  const edge = useMemo(() => edgeXml(uid, m), [uid, m]);
  const scene = useMemo(() => sceneXml(card, uid), [card, uid]);
  const name = useMemo(() => nameXml(card), [card]);
  const wedge = useMemo(() => wedgeXml(m), [m]);
  const mark = useMemo(() => markXml(card.kind), [card.kind]);
  const grain = useMemo(() => grainXml(finish, card.kind), [finish, card.kind]);
  const foil = useMemo(() => foilXml(finish, card.kind, uid), [finish, card.kind, uid]);
  const glare = useMemo(() => glareXml(finish, uid), [finish, uid]);
  const sparkA = useMemo(() => sparklesXml(finish, card.kind, 0), [finish, card.kind]);
  const sparkB = useMemo(() => sparklesXml(finish, card.kind, 1), [finish, card.kind]);

  const lit = useDerivedValue<number>(() => 1 - Math.min(1, Math.max(0, d.value)));
  const grainStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const foilStyle = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: -IW / 2 - l.value * IW * 0.5 }] }));
  const aStyle = useAnimatedStyle(() => ({ opacity: (0.25 + 0.75 * t.value) * lit.value }));
  const bStyle = useAnimatedStyle(() => ({ opacity: (1 - 0.75 * t.value) * lit.value }));

  return (
    <Scaled width={width}>
      <SvgXml xml={edge} width={W} height={H} style={StyleSheet.absoluteFill} />
      <View style={styles.picture}>
        <SvgXml xml={scene} width={IW} height={IH} />
        {grain && (
          <Animated.View pointerEvents="none" style={[styles.layer, grainStyle]}>
            <SvgXml xml={grain} width={IW} height={IH} />
          </Animated.View>
        )}
        {foil && (
          <Animated.View pointerEvents="none" style={[styles.foil, foilStyle]}>
            <SvgXml xml={foil} width={IW * 2} height={IH} />
          </Animated.View>
        )}
        {sparkA && (
          <Animated.View pointerEvents="none" style={[styles.layer, aStyle]}>
            <SvgXml xml={sparkA} width={IW} height={IH} />
          </Animated.View>
        )}
        {sparkB && (
          <Animated.View pointerEvents="none" style={[styles.layer, bStyle]}>
            <SvgXml xml={sparkB} width={IW} height={IH} />
          </Animated.View>
        )}
        <View style={styles.slab}>
          <SvgXml xml={wedge} width={IW} height={SLANT + 2} />
          <View style={styles.words}>
            <View pointerEvents="none" style={styles.mark}>
              <SvgXml xml={mark} width={MARK} height={MARK} accessibilityLabel={m.label} />
            </View>
            <Text fixed style={styles.text}>{card.description}</Text>
            <Text fixed style={styles.footer} numberOfLines={1}>♛ {card.title}</Text>
          </View>
          <SvgXml xml={name} width={IW} height={NAME_H} style={styles.name} accessibilityLabel={card.name} />
        </View>
      </View>
      <Glare xml={glare} light={l} lit={lit} />
    </Scaled>
  );
}

/** Drawings by their XML, parsed once: the same drawing mounted again (a list scrolling) costs no parsing. */
const parsed = new Map<string, ReturnType<typeof parse>>();
function Drawing({ xml, width, height, style, label }: { xml: string; width: number; height: number; style?: object; label?: string }) {
  let ast = parsed.get(xml);
  if (ast === undefined) {
    ast = parse(xml);
    parsed.set(xml, ast);
  }
  return <SvgAst ast={ast} override={{ width, height, style, accessibilityLabel: label }} />;
}

/**
 * A card for grids, lists and small spots (owner 2026-12-18: the page of twenty cards lagged): the same
 * face with four drawings (the picture, foil and frame are one) and nothing animating, parsed once per
 * card and kept as one GPU picture while it scrolls. Its face is drawn at the size the card is shown, not
 * at the design's 220 × 350 and shrunk: a phone paints a drawing pixel by pixel before it is shown, and a
 * card in a list is a small share of the design's pixels (a card in a feed, a fiftieth). The full card (the gleam, the moving foil, the
 * twinkle) is for looking at one card: the viewer and the scratch reveal.
 */
export const PowerCardLite = memo(function PowerCardLite({ card, width = W, taken, mine }: {
  card: CardFace;
  width?: number;
  /** In the library: somebody else holds it. Drained of colour and shine, and stamped; never by whom. */
  taken?: boolean;
  /** In the library: you hold it. A faint crown in the picture's corner. */
  mine?: boolean;
}) {
  // Ids from the card, not the mount, so its drawings are the same strings every time (the parse cache).
  const uid = `k${card.key.replace(/[^a-zA-Z0-9]/g, '')}`;
  const m = taken ? DRAINED : (KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!);
  const height = width * CARD_RATIO, scale = width / W;
  return (
    <View renderToHardwareTextureAndroid shouldRasterizeIOS style={{ width, height, borderRadius: CORNER * scale, overflow: 'hidden' }}>
      <Drawing xml={faceXml(card, uid, m, !taken, width >= 100 ? 1 : 0)} width={width} height={height} style={StyleSheet.absoluteFill} />
      <View style={[styles.base, { transform: [{ scale }], transformOrigin: 'top left' }]}>
        <View style={[styles.picture, styles.clear]}>
          <View style={styles.slab}>
            <Drawing xml={wedgeXml(m)} width={IW} height={SLANT + 2} />
            <View style={styles.words}>
              <View pointerEvents="none" style={styles.mark}>
                <Drawing xml={markXml(card.kind)} width={MARK} height={MARK} label={KIND_COLOURS[card.kind]?.label} />
              </View>
              <Text fixed style={styles.text}>{card.description}</Text>
              <Text fixed style={styles.footer} numberOfLines={1}>♛ {card.title}</Text>
            </View>
            <Drawing xml={nameXml(card, taken ? '#9CA3AF' : undefined)} width={IW} height={NAME_H} style={styles.name} label={card.name} />
          </View>
        </View>
      </View>
      {taken && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade]} />}
      {taken && <Drawing xml={stampXml()} width={STAMP.w * scale} height={STAMP.h * scale} style={{ position: 'absolute', left: STAMP.x * scale, top: STAMP.y * scale }} label="Taken" />}
      {mine && <Drawing xml={crownXml()} width={CROWN.size * scale} height={CROWN.size * scale} style={{ position: 'absolute', left: CROWN.x * scale, top: CROWN.y * scale }} label="Yours" />}
    </View>
  );
});

/** The back of a card, the same for every card: what an opponent sees you holding. */
export function CardBack({ width = W, light }: { width?: number; light?: SharedValue<number> }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const still = useSharedValue<number>(0.3);
  const xml = useMemo(() => backXml(uid), [uid]);
  const glare = useMemo(() => glareXml('rare', uid), [uid]);
  return (
    <Scaled width={width}>
      <SvgXml xml={xml} width={W} height={H} />
      <Text fixed style={styles.backWord}>Arena</Text>
      <Glare xml={glare} light={light ?? still} />
    </Scaled>
  );
}

function backXml(uid: string): string {
  const cx = W / 2;
  const cy = 158;
  let lattice = '';
  for (let x = -H; x < W + H; x += 18) lattice += `M${x} 0L${x + H} ${H}M${x} ${H}L${x + H} 0`;
  let rays = '';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const d = 0.05;
    rays += `<path d="M0 0L${(Math.cos(a - d) * 92).toFixed(1)} ${(Math.sin(a - d) * 92).toFixed(1)}L${(Math.cos(a + d) * 92).toFixed(1)} ${(Math.sin(a + d) * 92).toFixed(1)}Z" fill="#FBBF24" opacity="${i % 2 ? 0.05 : 0.12}"/>`;
  }
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
<linearGradient id="bk${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3F4F6"/><stop offset="0.38" stop-color="#9CA3AF"/><stop offset="1" stop-color="#374151"/></linearGradient>
<radialGradient id="bg${uid}" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#1E293B"/><stop offset="1" stop-color="#070B16"/></radialGradient>
<radialGradient id="md${uid}" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#1F2937"/><stop offset="1" stop-color="#0B1120"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" rx="${CORNER}" fill="url(#bk${uid})"/>
<rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="1" fill="url(#bg${uid})"/>
<path d="${lattice}" stroke="#CBD5E1" stroke-opacity="0.06" stroke-width="1" fill="none"/>
<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="1" fill="none" stroke="#9CA3AF" stroke-opacity="0.35" stroke-width="1"/>
<rect x="19" y="19" width="${W - 38}" height="${H - 38}" rx="0" fill="none" stroke="#9CA3AF" stroke-opacity="0.15" stroke-width="1" stroke-dasharray="2 4"/>
<g transform="translate(${cx} ${cy})">${rays}</g>
<circle cx="${cx}" cy="${cy}" r="62" fill="url(#md${uid})" stroke="#D1D5DB" stroke-opacity="0.7" stroke-width="2"/>
<circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="#FBBF24" stroke-opacity="0.45" stroke-width="1"/>
<circle cx="${cx}" cy="${cy}" r="70" fill="none" stroke="#D1D5DB" stroke-opacity="0.2" stroke-width="1" stroke-dasharray="1.5 5"/>
<g transform="translate(${cx - 46} ${cy - 46}) scale(1.92)"><path d="M9 39L33 15M33 15l5-6-1 7zM39 39L15 15M15 15l-5-6 1 7z" fill="none" stroke="#E5E7EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 33l8 8M33 41l8-8" stroke="#E5E7EB" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="24" r="3.2" fill="#FBBF24"/></g>
${sparklePath(cx, 52, 10, '#FBBF24')}
</svg>`;
}

const styles = StyleSheet.create({
  base: { position: 'absolute', left: 0, top: 0, width: W, height: H },
  // The picture's window in the frame; it trims the foil, the sparkles and the sign.
  picture: { position: 'absolute', left: FRAME, top: FRAME, width: IW, height: IH, borderRadius: 1, overflow: 'hidden', backgroundColor: '#070B16' },
  // Over a taken card.
  shade: { backgroundColor: 'rgba(5,7,13,0.35)' },
  // On a small card the picture is already in the face's drawing underneath.
  clear: { backgroundColor: 'transparent' },
  foil: { position: 'absolute', left: 0, top: 0, width: IW * 2, height: IH },
  layer: { position: 'absolute', left: 0, top: 0, width: IW, height: IH },
  glare: { position: 'absolute', left: 0, top: 0, width: W * 2, height: H },
  // The slab grows up from the bottom with the words; its slanted top is the wedge, and the name stands on it.
  slab: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  words: { marginTop: -2, minHeight: 94, paddingTop: 14, paddingHorizontal: 10, paddingBottom: 22, backgroundColor: SLAB },
  // Hung from the slab's top, low enough to lie wholly under the slanted edge; the card's bottom trims it.
  mark: { position: 'absolute', right: 2, top: 12 - SLANT, opacity: 0.1 },
  name: { position: 'absolute', left: 0, top: NAME_AT.under - NAME_AT.y },
  // Figtree (owner 2026-12-31), the one place it is used: the card's words and its fine print.
  text: { fontFamily: fonts.card, fontSize: 12, lineHeight: 17, color: '#D1D5DB' },
  // The title as fine print on the bottom edge, like the small line at the foot of a trading card (owner 2026-12-31).
  footer: { position: 'absolute', right: 10, bottom: 5, fontFamily: fonts.card, fontSize: 6.6, lineHeight: 9, letterSpacing: 1.3, textTransform: 'uppercase', color: '#6B7280' },
  backWord: { position: 'absolute', left: 0, right: 0, top: 262, textAlign: 'center', fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 3, color: '#E5E7EB' },
});
