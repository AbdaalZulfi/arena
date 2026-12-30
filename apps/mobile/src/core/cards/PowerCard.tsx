import { memo, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { parse, SvgAst, SvgXml } from 'react-native-svg';

import { emblemBody } from '@/src/core/cards/emblems';
import { outline } from '@/src/core/cards/outline';
import { fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A power card (PLAN.md 3.9). One design at every size: laid out at 228 × 350 and scaled to `width`.
 * Owner decisions 2026-12-30: one steel frame on every card, square corners, the name plain white, and the
 * kind as a small steel mark with a hairline of the kind's colour, so the art alone carries colour. Rarity
 * is three levels, told only by the art's light: standard, a silver sheen; epic, the kind's colour and
 * sparkles; legendary, gold and more sparkles. `light` (-1..1, further for a sweep) moves the foil and the
 * gleam; `twinkle` (0..1) the sparkles. Without them the card is still, caught in the light.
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

const W = 228;
const H = 350;
/** Height over width: a Yu-Gi-Oh card's 59 × 86 mm (user decision 2026-12-17: 1.4 looked fat). */
export const CARD_RATIO = H / W;
const ART_W = 198;
const ART_H = 140;

const sparklePath = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 10})" d="M5 0C5.4 3.6 6.4 4.6 10 5 6.4 5.4 5.4 6.4 5 10 4.6 6.4 3.6 5.4 0 5 3.6 4.6 4.6 3.6 5 0Z" fill="${fill}"/>`;

type Palette = { light: string; mid: string; dark: string };

/** A taken card's colours in the library: none (owner 2026-12-30: "Stamped", drained of colour and shine). */
const DRAINED: Palette = { light: '#D1D5DB', mid: '#6B7280', dark: '#1F2937' };

/** The still art: a glow, light rays and rings from the centre, and the emblem in the middle, glowing. */
function artXml(card: CardFace, uid: string, m: Palette = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!): string {
  const cx = ART_W / 2;
  const cy = ART_H / 2;
  let rays = '';
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const d = 0.07;
    const r = 170;
    rays += `<path d="M0 0L${(Math.cos(a - d) * r).toFixed(1)} ${(Math.sin(a - d) * r).toFixed(1)}L${(Math.cos(a + d) * r).toFixed(1)} ${(Math.sin(a + d) * r).toFixed(1)}Z" fill="${i % 2 ? m.dark : m.mid}" opacity="${i % 2 ? 0.55 : 0.16}"/>`;
  }
  const e = 92;
  const ex = cx - e / 2;
  const ey = cy - e / 2;
  const at = `translate(${ex} ${ey}) scale(${e / 48})`;
  return `<svg width="${ART_W}" height="${ART_H}" viewBox="0 0 ${ART_W} ${ART_H}">
<defs>
<pattern id="dt${uid}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1" fill="${m.dark}" opacity="0.8"/></pattern>
<radialGradient id="gl${uid}" cx="50%" cy="50%" r="62%"><stop offset="0" stop-color="${m.mid}" stop-opacity="0.5"/><stop offset="0.4" stop-color="${m.dark}" stop-opacity="0.65"/><stop offset="1" stop-color="#070B16" stop-opacity="0"/></radialGradient>
<radialGradient id="vg${uid}" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#05070D" stop-opacity="0"/><stop offset="1" stop-color="#05070D" stop-opacity="0.75"/></radialGradient>
</defs>
<rect width="${ART_W}" height="${ART_H}" fill="#070B16"/>
<rect width="${ART_W}" height="${ART_H}" fill="url(#dt${uid})"/>
<g transform="translate(${cx} ${cy})">${rays}</g>
<rect width="${ART_W}" height="${ART_H}" fill="url(#gl${uid})"/>
<circle cx="${cx}" cy="${cy}" r="56" fill="none" stroke="${m.mid}" stroke-opacity="0.35" stroke-width="1"/>
<circle cx="${cx}" cy="${cy}" r="64" fill="none" stroke="${m.light}" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="1.5 5"/>
<g transform="${at}" opacity="0.28">${emblemBody(card.key, m.mid, 7)}</g>
<g transform="${at}" opacity="0.5">${emblemBody(card.key, m.mid, 4)}</g>
<g transform="${at}">${emblemBody(card.key, m.light)}</g>
<rect width="${ART_W}" height="${ART_H}" fill="url(#vg${uid})"/>
</svg>`;
}

/** Diagonal etched lines across a w × h layer (the foil's grain). */
function etched(w: number, h: number, colour: string, opacity: number): string {
  let d = '';
  for (let x = -h; x < w + h; x += 6) d += `M${x} 0L${x - h * 0.55} ${h}`;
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

const NAME_W = 168;
const MARK = 24;

/**
 * The name as outlines, not SVG text: a phone's text engine may place SVG text letter by letter, badly (see
 * `outline`). Plain white on every card (owner 2026-12-30: no colours on the name); a long name is set
 * smaller so it stays beside the kind's mark.
 */
function nameXml(card: CardFace, fill = '#F9FAFB'): string {
  let size = 30;
  let line = outline(card.name, size, { y: 29, letterSpacing: 0.5 });
  if (line.width > NAME_W - 2) {
    size = Math.floor((size * (NAME_W - 2)) / line.width);
    line = outline(card.name, size, { y: 29, letterSpacing: 0.5 });
  }
  return `<svg width="${NAME_W}" height="34" viewBox="0 0 ${NAME_W} 34"><path d="${line.d}" fill="${fill}"/></svg>`;
}

/** The four kinds' signs on a 24 × 24 grid: a clover, a sword, two arrows passing (it's for both of you), a shield. */
const SIGNS: Record<string, (c: string) => string> = {
  luck: (c) => `<g fill="${c}" stroke="none"><circle cx="12" cy="7.4" r="3.5"/><circle cx="16.6" cy="12" r="3.5"/><circle cx="12" cy="16.6" r="3.5"/><circle cx="7.4" cy="12" r="3.5"/></g>`,
  rival: () => '<path d="M12 2.5l2.6 3.2v8.800H9.400V5.700zM6.500 14.500h11M12 14.500v6"/>',
  role: () => '<path d="M4.500 8.500h14M15.500 5l3.500 3.500-3.500 3.500M19.500 15.500h-14M8.500 12L5 15.500 8.500 19"/>',
  guard: () => '<path d="M12 3l7.200 2.700v5.500c0 4.400-2.900 7.700-7.200 9.400-4.300-1.700-7.200-5-7.200-9.400V5.700z"/>',
};

/**
 * The kind's mark (owner 2026-12-30: "struck in steel"; it has to be quiet and of the card's own metal): the
 * kind's sign pressed into a steel coin, with a hairline of the kind's colour around it.
 */
function markXml(kind: string, uid: string, m: Palette = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!): string {
  const sign = SIGNS[kind] ?? SIGNS.luck!;
  const at = 'translate(8.6 8.6) scale(0.62)';
  const line = 'fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6"';
  return `<svg width="32" height="32" viewBox="0 0 32 32"><defs><linearGradient id="mk${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.3" stop-color="#C7CCD6"/><stop offset="0.66" stop-color="#6B7280"/><stop offset="1" stop-color="#1F2937"/></linearGradient></defs>
<circle cx="16" cy="16.6" r="13" fill="#05070D" fill-opacity="0.5"/>
<circle cx="16" cy="16" r="13" fill="url(#mk${uid})"/>
<circle cx="16" cy="16" r="13" fill="none" stroke="#0B1120" stroke-opacity="0.55" stroke-width="0.8"/>
<circle cx="16" cy="16" r="10.8" fill="none" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="0.6"/>
<circle cx="16" cy="16" r="14.6" fill="none" stroke="${m.mid}" stroke-opacity="0.9" stroke-width="0.8"/>
<g transform="translate(0.7 0.7)"><g transform="${at}" ${line} stroke="#FFFFFF" stroke-opacity="0.75">${sign('#FFFFFF')}</g></g>
<g transform="${at}" ${line} stroke="#1F2937">${sign('#1F2937')}</g>
</svg>`;
}

/**
 * The foil over the art, twice its width so it can slide: etched grain all over, and a bright band in
 * the middle that catches the light. Null for a common card (no foil, only the gleam).
 */
function foilXml(rarity: string, kind: string, uid: string): string | null {
  const metal = METAL[rarity];
  const ghost = rarity === 'ghost';
  if (!metal) return null;
  const f = metal(KIND_COLOURS[kind] ?? KIND_COLOURS.luck!);
  const fw = ART_W * 2;
  const wide = rarity === 'legendary' || ghost ? 0.2 : 0.14;
  const stop = (o: number, c: string, a: number) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
  const band = `<linearGradient id="f${uid}" x1="0" y1="0" x2="1" y2="0.3">${stop(0.5 - wide, f.band, 0)}${stop(0.5 - wide / 3, f.band, f.bandA * 0.6)}${stop(0.5, f.core, f.bandA)}${stop(0.5 + wide / 3, f.band, f.bandA * 0.6)}${stop(0.5 + wide, f.band, 0)}</linearGradient>`;
  const tint = f.tint ? `<rect width="${fw}" height="${ART_H}" fill="${f.tint}" opacity="${ghost ? 0.2 : 0.08}"/>` : '';
  return `<svg width="${fw}" height="${ART_H}" viewBox="0 0 ${fw} ${ART_H}"><defs>${band}</defs>${tint}${etched(fw, ART_H, f.grain, f.grainA)}<rect width="${fw}" height="${ART_H}" fill="url(#f${uid})"/></svg>`;
}

/** Two sets of sparkles over the art (epic, legendary) that twinkle in turn. */
function sparklesXml(rarity: string, kind: string, set: 0 | 1): string | null {
  const m = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!;
  const epic: [number, number, number][][] = [[[30, 26, 12], [178, 104, 9]], [[162, 30, 8], [48, 108, 7]]];
  const legendary: [number, number, number][][] = [
    [[26, 24, 14], [182, 34, 10], [58, 112, 8], [144, 120, 7]],
    [[168, 98, 14], [104, 14, 7], [194, 70, 7], [18, 78, 8]],
  ];
  const list = rarity === 'epic' ? epic[set] : rarity === 'legendary' || rarity === 'ghost' ? legendary[set] : null;
  if (!list) return null;
  const tone = rarity === 'legendary' ? '#FCD34D' : rarity === 'ghost' ? '#E0F2FE' : m.light;
  const body = list.map(([x, y, sz], i) => sparklePath(x, y, sz, i % 2 ? tone : '#FFFFFF')).join('');
  return `<svg width="${ART_W}" height="${ART_H}" viewBox="0 0 ${ART_W} ${ART_H}">${body}</svg>`;
}

/** The gleam that crosses the whole card, twice its width; stronger the rarer the card. */
function glareXml(rarity: string, uid: string): string {
  const a = rarity === 'legendary' || rarity === 'ghost' ? 0.3 : rarity === 'epic' ? 0.22 : rarity === 'rare' ? 0.17 : 0.13;
  return `<svg width="${W * 2}" height="${H}" viewBox="0 0 ${W * 2} ${H}"><defs><linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="0.5"><stop offset="0.4" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.48" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset="0.52" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs><rect width="${W * 2}" height="${H}" fill="url(#g${uid})"/></svg>`;
}

/** The card's outer corner: square, with the edge just taken off (owner 2026-12-30). */
const CORNER = 2;

/** The frame: the same steel on every card (owner 2026-12-30), whatever its kind. */
function edgeXml(uid: string): string {
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ed${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E5E7EB"/><stop offset="0.36" stop-color="#6B7280"/><stop offset="1" stop-color="#111827"/></linearGradient></defs><rect width="${W}" height="${H}" rx="${CORNER}" fill="url(#ed${uid})"/></svg>`;
}

/** Over a taken card: a shade, and "Taken" struck across it at a slant. */
function stampXml(): string {
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#05070D" fill-opacity="0.35"/><g transform="rotate(-14 114 150)"><rect x="40" y="123" width="148" height="54" rx="2" fill="#111827" fill-opacity="0.6" stroke="#F9FAFB" stroke-width="2"/><rect x="44.5" y="127.5" width="139" height="45" rx="1" fill="none" stroke="#F9FAFB" stroke-width="1"/><path d="${outline('TAKEN', 40, { x: 116, y: 164.5, anchor: 'middle', letterSpacing: 4 }).d}" fill="#F9FAFB"/></g></svg>`;
}

/**
 * On a card of yours in the library (owner 2026-12-30: no "Yours" tag; "a crown watermark"): a faint steel crown
 * in the quiet space under the text. Not amber: amber is the winner's.
 */
function crownXml(): string {
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g transform="translate(78 247) scale(3)" fill="#E5E7EB" fill-opacity="0.1" stroke="#E5E7EB" stroke-opacity="0.22" stroke-width="0.35" stroke-linejoin="round"><path d="M3 17.5L1.500 6.500l5.700 4.300L12 3l4.800 7.800 5.700-4.300L21 17.500z"/><path d="M3.300 19.300h17.400v2.200H3.300z"/></g></svg>`;
}

/** Scales a 228 × 350 layout to `width`, clipped to the card's corners. */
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
  const edge = useMemo(() => edgeXml(uid), [uid]);
  const mark = useMemo(() => markXml(card.kind, uid), [card.kind, uid]);
  const art = useMemo(() => artXml(card, uid), [card, uid]);
  const finish = finishOf(card);
  const name = useMemo(() => nameXml(card), [card]);
  const foil = useMemo(() => foilXml(finish, card.kind, uid), [finish, card.kind, uid]);
  const glare = useMemo(() => glareXml(finish, uid), [finish, uid]);
  const sparkA = useMemo(() => sparklesXml(finish, card.kind, 0), [finish, card.kind]);
  const sparkB = useMemo(() => sparklesXml(finish, card.kind, 1), [finish, card.kind]);
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;

  const lit = useDerivedValue<number>(() => 1 - Math.min(1, Math.max(0, d.value)));
  const foilStyle = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: -ART_W / 2 - l.value * ART_W * 0.5 }] }));
  const aStyle = useAnimatedStyle(() => ({ opacity: (0.25 + 0.75 * t.value) * lit.value }));
  const bStyle = useAnimatedStyle(() => ({ opacity: (1 - 0.75 * t.value) * lit.value }));

  return (
    <Scaled width={width}>
      <SvgXml xml={edge} width={W} height={H} style={StyleSheet.absoluteFill} />
      <View style={[styles.inner, { borderColor: m.dark }]}>
        <View style={styles.head}>
          <SvgXml xml={name} width={NAME_W} height={34} accessibilityLabel={card.name} />
          <SvgXml xml={mark} width={MARK} height={MARK} accessibilityLabel={m.label} />
        </View>
        <View style={[styles.art, { borderColor: m.dark }]}>
          <SvgXml xml={art} width={ART_W} height={ART_H} />
          {foil && (
            <Animated.View pointerEvents="none" style={[styles.foil, foilStyle]}>
              <SvgXml xml={foil} width={ART_W * 2} height={ART_H} />
            </Animated.View>
          )}
          {sparkA && (
            <Animated.View pointerEvents="none" style={[styles.layer, aStyle]}>
              <SvgXml xml={sparkA} width={ART_W} height={ART_H} />
            </Animated.View>
          )}
          {sparkB && (
            <Animated.View pointerEvents="none" style={[styles.layer, bStyle]}>
              <SvgXml xml={sparkB} width={ART_W} height={ART_H} />
            </Animated.View>
          )}
        </View>
        <Text fixed style={styles.text}>{card.description}</Text>
        <Text fixed style={styles.footer} numberOfLines={1}>♛ {card.title}</Text>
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
 * face with three drawings instead of seven and nothing animating, parsed once per card and kept as one
 * GPU picture while it scrolls. The full card (the gleam, the moving foil, the twinkle) is for looking at
 * one card: the viewer and the scratch reveal.
 */
export const PowerCardLite = memo(function PowerCardLite({ card, width = W, taken, mine }: {
  card: CardFace;
  width?: number;
  /** In the library: somebody else holds it. Drained of colour and shine, and stamped; never by whom. */
  taken?: boolean;
  /** In the library: you hold it. A faint crown under its text. */
  mine?: boolean;
}) {
  // Ids from the card, not the mount, so its drawings are the same strings every time (the parse cache).
  const uid = `k${card.key.replace(/[^a-zA-Z0-9]/g, '')}`;
  const finish = finishOf(card);
  const m = taken ? DRAINED : (KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!);
  const foil = taken ? null : foilXml(finish, card.kind, uid);
  return (
    <View renderToHardwareTextureAndroid shouldRasterizeIOS>
      <Scaled width={width}>
        <Drawing xml={edgeXml(uid)} width={W} height={H} style={StyleSheet.absoluteFill} />
        <View style={[styles.inner, { borderColor: m.dark }]}>
          <View style={styles.head}>
            <Drawing xml={nameXml(card, taken ? '#9CA3AF' : undefined)} width={NAME_W} height={34} label={card.name} />
            <Drawing xml={markXml(card.kind, uid, m)} width={MARK} height={MARK} label={KIND_COLOURS[card.kind]?.label} />
          </View>
          <View style={[styles.art, { borderColor: m.dark }]}>
            <Drawing xml={artXml(card, uid, m)} width={ART_W} height={ART_H} />
            {/* The foil where the light usually rests, still. */}
            {foil && (
              <View pointerEvents="none" style={[styles.foil, { transform: [{ translateX: -ART_W / 2 - 0.3 * ART_W * 0.5 }] }]}>
                <Drawing xml={foil} width={ART_W * 2} height={ART_H} />
              </View>
            )}
          </View>
          <Text fixed style={styles.text}>{card.description}</Text>
          <Text fixed style={styles.footer} numberOfLines={1}>♛ {card.title}</Text>
        </View>
        {taken && <Drawing xml={stampXml()} width={W} height={H} style={StyleSheet.absoluteFill} label="Taken" />}
        {mine && <Drawing xml={crownXml()} width={W} height={H} style={StyleSheet.absoluteFill} label="Yours" />}
      </Scaled>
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
  inner: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderRadius: 1, backgroundColor: '#111827', padding: 10, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  art: { width: ART_W + 2, height: ART_H + 2, borderRadius: 1, borderWidth: 1, overflow: 'hidden' },
  foil: { position: 'absolute', left: 0, top: 0, width: ART_W * 2, height: ART_H },
  layer: { position: 'absolute', left: 0, top: 0, width: ART_W, height: ART_H },
  glare: { position: 'absolute', left: 0, top: 0, width: W * 2, height: H },
  text: { fontSize: 12, lineHeight: 17, color: '#D1D5DB' },
  footer: { marginTop: 'auto', textAlign: 'right', fontSize: 9.5, color: '#6B7280', letterSpacing: 0.2 },
  backWord: { position: 'absolute', left: 0, right: 0, top: 262, textAlign: 'center', fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 3, color: '#E5E7EB' },
});
