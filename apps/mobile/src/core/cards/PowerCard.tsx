import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { emblemBody } from '@/src/core/cards/emblems';
import { fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A power card (PLAN.md 3.9, the "Arena title powers" canvas). One design at every size: laid out at
 * 250 × 350 and scaled to `width`. The edge is the kind's colour and the same on every card; rarity is in
 * the light (user decisions 2026-12-17): common, a gleam; rare, etched silver foil in the art; epic, a
 * prismatic band and sparkles; legendary, rainbow holo all over the art and more sparkles. `light` (-1..1,
 * further for a sweep) moves the foil and the gleam; `twinkle` (0..1) the sparkles. Without them the card
 * is still, caught in the light.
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
  role: { light: '#A7F3D0', mid: '#10B981', dark: '#064E3B', ink: '#34D399', label: 'Role' },
  guard: { light: '#BFDBFE', mid: '#3B82F6', dark: '#1E3A8A', ink: '#60A5FA', label: 'Guard' },
};

const W = 250;
const H = 350;
const ART_W = 220;
const ART_H = 140;
export const RAINBOW = ['#FF5E7E', '#FFB547', '#FFF36B', '#5BFFA0', '#4DC9FF', '#9B7BFF', '#FF6BD6'];

const sparklePath = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 10})" d="M5 0C5.4 3.6 6.4 4.6 10 5 6.4 5.4 5.4 6.4 5 10 4.6 6.4 3.6 5.4 0 5 3.6 4.6 4.6 3.6 5 0Z" fill="${fill}"/>`;

/** The still art: a glow, light rays and rings from the centre, and the emblem in the middle, glowing. */
function artXml(card: CardFace, uid: string): string {
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;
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
function etched(w: number, h: number, opacity: number): string {
  let d = '';
  for (let x = -h; x < w + h; x += 6) d += `M${x} 0L${x - h * 0.55} ${h}`;
  return `<path d="${d}" stroke="#FFFFFF" stroke-width="0.8" stroke-opacity="${opacity}" fill="none"/>`;
}

/**
 * The foil over the art, twice its width so it can slide: its brightest part is in the middle. Null for
 * a common card (no foil, only the gleam).
 */
function foilXml(rarity: string, uid: string): string | null {
  const fw = ART_W * 2;
  const stops = (list: [number, string, number][]) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
  let body: string;
  if (rarity === 'rare') {
    body = `<linearGradient id="f${uid}" x1="0" y1="0" x2="1" y2="0.25">${stops([[0.3, '#FFFFFF', 0], [0.46, '#E5E7EB', 0.32], [0.5, '#FFFFFF', 0.5], [0.54, '#E5E7EB', 0.32], [0.7, '#FFFFFF', 0]])}</linearGradient>`;
    return `<svg width="${fw}" height="${ART_H}" viewBox="0 0 ${fw} ${ART_H}"><defs>${body}</defs>${etched(fw, ART_H, 0.1)}<rect width="${fw}" height="${ART_H}" fill="url(#f${uid})"/></svg>`;
  }
  if (rarity === 'epic') {
    const band: [number, string, number][] = [[0.28, RAINBOW[0]!, 0]];
    RAINBOW.forEach((c, i) => band.push([0.33 + (i / (RAINBOW.length - 1)) * 0.34, c, 0.42]));
    band.push([0.72, RAINBOW[6]!, 0]);
    body = `<linearGradient id="f${uid}" x1="0" y1="0" x2="1" y2="0.3">${stops(band)}</linearGradient>
<linearGradient id="w${uid}" x1="0" y1="0" x2="1" y2="0.3">${stops([[0.44, '#FFFFFF', 0], [0.5, '#FFFFFF', 0.35], [0.56, '#FFFFFF', 0]])}</linearGradient>`;
    return `<svg width="${fw}" height="${ART_H}" viewBox="0 0 ${fw} ${ART_H}"><defs>${body}</defs>${etched(fw, ART_H, 0.07)}<rect width="${fw}" height="${ART_H}" fill="url(#f${uid})"/><rect width="${fw}" height="${ART_H}" fill="url(#w${uid})"/></svg>`;
  }
  if (rarity === 'legendary') {
    const holo: [number, string, number][] = [];
    const n = 21;
    for (let i = 0; i <= n; i++) holo.push([i / n, RAINBOW[i % RAINBOW.length]!, 0.36]);
    body = `<linearGradient id="f${uid}" x1="0" y1="0" x2="1" y2="0.4">${stops(holo)}</linearGradient>
<linearGradient id="w${uid}" x1="0" y1="0" x2="1" y2="0.4">${stops([[0.38, '#FFFFFF', 0], [0.5, '#FFFFFF', 0.55], [0.62, '#FFFFFF', 0]])}</linearGradient>`;
    return `<svg width="${fw}" height="${ART_H}" viewBox="0 0 ${fw} ${ART_H}"><defs>${body}</defs><rect width="${fw}" height="${ART_H}" fill="url(#f${uid})"/>${etched(fw, ART_H, 0.14)}<rect width="${fw}" height="${ART_H}" fill="url(#w${uid})"/></svg>`;
  }
  return null;
}

/** Two sets of sparkles over the art (epic, legendary) that twinkle in turn. */
function sparklesXml(rarity: string, kind: string, set: 0 | 1): string | null {
  const m = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!;
  const epic: [number, number, number][][] = [[[30, 26, 13], [186, 104, 10]], [[170, 30, 9], [48, 108, 7]]];
  const legendary: [number, number, number][][] = [
    [[26, 24, 15], [190, 34, 11], [58, 112, 9], [150, 120, 8]],
    [[176, 98, 15], [108, 14, 8], [204, 70, 7], [18, 78, 8]],
  ];
  const list = rarity === 'epic' ? epic[set] : rarity === 'legendary' ? legendary[set] : null;
  if (!list) return null;
  const body = list.map(([x, y, s], i) => sparklePath(x, y, s, i % 2 ? m.light : '#FFFFFF')).join('');
  return `<svg width="${ART_W}" height="${ART_H}" viewBox="0 0 ${ART_W} ${ART_H}">${body}</svg>`;
}

/** The gleam that crosses the whole card, twice its width; stronger the rarer the card. */
function glareXml(rarity: string, uid: string): string {
  const a = rarity === 'legendary' ? 0.3 : rarity === 'epic' ? 0.22 : rarity === 'rare' ? 0.17 : 0.13;
  return `<svg width="${W * 2}" height="${H}" viewBox="0 0 ${W * 2} ${H}"><defs><linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="0.5"><stop offset="0.4" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.48" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset="0.52" stop-color="#FFFFFF" stop-opacity="${a * 0.6}"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs><rect width="${W * 2}" height="${H}" fill="url(#g${uid})"/></svg>`;
}

function edgeXml(kind: string, uid: string): string {
  const m = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ed${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.light}"/><stop offset="0.38" stop-color="${m.mid}"/><stop offset="1" stop-color="${m.dark}"/></linearGradient></defs><rect width="${W}" height="${H}" rx="12" fill="url(#ed${uid})"/></svg>`;
}

/** Scales a 250 × 350 layout to `width`, clipped to the card's rounded corners. */
function Scaled({ width, children }: { width: number; children: React.ReactNode }) {
  const s = width / W;
  return (
    <View style={{ width, height: width * 1.4, borderRadius: 12 * s, overflow: 'hidden' }}>
      <View style={[styles.base, { transform: [{ scale: s }], transformOrigin: 'top left' }]}>{children}</View>
    </View>
  );
}

/** The gleam across the card, moved by the light. */
function Glare({ xml, light }: { xml: string; light: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -W / 2 - light.value * W * 0.62 }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.glare, style]}>
      <SvgXml xml={xml} width={W * 2} height={H} />
    </Animated.View>
  );
}

export function PowerCard({ card, width = W, light, twinkle }: {
  card: CardFace;
  width?: number;
  light?: SharedValue<number>;
  twinkle?: SharedValue<number>;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const still = useSharedValue<number>(0.3);
  const half = useSharedValue<number>(0.5);
  const l = light ?? still;
  const t = twinkle ?? half;
  const edge = useMemo(() => edgeXml(card.kind, uid), [card.kind, uid]);
  const art = useMemo(() => artXml(card, uid), [card, uid]);
  const foil = useMemo(() => foilXml(card.rarity, uid), [card.rarity, uid]);
  const glare = useMemo(() => glareXml(card.rarity, uid), [card.rarity, uid]);
  const sparkA = useMemo(() => sparklesXml(card.rarity, card.kind, 0), [card.rarity, card.kind]);
  const sparkB = useMemo(() => sparklesXml(card.rarity, card.kind, 1), [card.rarity, card.kind]);
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;

  const foilStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -ART_W / 2 - l.value * ART_W * 0.5 }] }));
  const aStyle = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * t.value }));
  const bStyle = useAnimatedStyle(() => ({ opacity: 1 - 0.75 * t.value }));

  return (
    <Scaled width={width}>
      <SvgXml xml={edge} width={W} height={H} style={StyleSheet.absoluteFill} />
      <View style={[styles.inner, { borderColor: m.dark }]}>
        <View style={styles.head}>
          <Text fixed style={styles.name} numberOfLines={1}>{card.name}</Text>
          <Text fixed style={styles.kind}>{m.label}</Text>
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
      <Glare xml={glare} light={l} />
    </Scaled>
  );
}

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
<rect width="${W}" height="${H}" rx="12" fill="url(#bk${uid})"/>
<rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="8" fill="url(#bg${uid})"/>
<path d="${lattice}" stroke="#CBD5E1" stroke-opacity="0.06" stroke-width="1" fill="none"/>
<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="6" fill="none" stroke="#9CA3AF" stroke-opacity="0.35" stroke-width="1"/>
<rect x="19" y="19" width="${W - 38}" height="${H - 38}" rx="4" fill="none" stroke="#9CA3AF" stroke-opacity="0.15" stroke-width="1" stroke-dasharray="2 4"/>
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
  inner: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderRadius: 8, backgroundColor: '#111827', padding: 10, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.5, color: '#F9FAFB', flexShrink: 1 },
  kind: { fontSize: 11, color: '#6B7280' },
  art: { width: ART_W + 2, height: ART_H + 2, borderRadius: 6, borderWidth: 1, overflow: 'hidden' },
  foil: { position: 'absolute', left: 0, top: 0, width: ART_W * 2, height: ART_H },
  layer: { position: 'absolute', left: 0, top: 0, width: ART_W, height: ART_H },
  glare: { position: 'absolute', left: 0, top: 0, width: W * 2, height: H },
  text: { fontSize: 13.5, lineHeight: 19, color: '#D1D5DB' },
  footer: { marginTop: 'auto', textAlign: 'right', fontSize: 9.5, color: '#6B7280', letterSpacing: 0.2 },
  backWord: { position: 'absolute', left: 0, right: 0, top: 262, textAlign: 'center', fontFamily: fonts.display, fontSize: 34, lineHeight: 36, letterSpacing: 3, color: '#E5E7EB' },
});
