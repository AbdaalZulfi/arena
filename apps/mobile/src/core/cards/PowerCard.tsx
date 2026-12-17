import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { emblemBody } from '@/src/core/cards/emblems';
import { fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * A power card (PLAN.md 3.9, the "Arena title powers" canvas). One design at every size: it is laid out
 * at 250 × 350 and scaled to `width`. The edge is the kind's colour; rarity shows only in the art (plain,
 * a sheen, sheen and sparkles, holographic foil and sparkles); the kind is tiny and grey top right, the
 * title a tiny grey footer. Always on the dark card, in the light theme too (like the poster).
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

function artXml(card: CardFace, uid: string): string {
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;
  const sparkle = (x: number, y: number, s: number, o = 1) =>
    `<path transform="translate(${x} ${y}) scale(${s / 10})" opacity="${o}" d="M5 0C5.4 3.6 6.4 4.6 10 5 6.4 5.4 5.4 6.4 5 10 4.6 6.4 3.6 5.4 0 5 3.6 4.6 4.6 3.6 5 0Z" fill="${m.light}"/>`;
  const sheen = (a: number) => `<rect width="${ART_W}" height="${ART_H}" fill="url(#sh${uid})" opacity="${a}"/>`;
  const foil =
    card.rarity === 'rare' ? sheen(0.7)
    : card.rarity === 'epic' ? sheen(1) + sparkle(30, 25, 12, 0.9) + sparkle(176, 90, 10, 0.8) + sparkle(154, 20, 7, 0.7)
    : card.rarity === 'legendary'
      ? `<rect width="${ART_W}" height="${ART_H}" fill="url(#ho${uid})"/>` + sparkle(26, 22, 14) + sparkle(180, 28, 10, 0.9) + sparkle(44, 100, 9, 0.8) +
        sparkle(166, 94, 13) + sparkle(108, 10, 7, 0.7) + sparkle(200, 66, 6, 0.7)
      : '';
  const e = 104;
  return `<svg width="${ART_W}" height="${ART_H}" viewBox="0 0 ${ART_W} ${ART_H}">
<defs>
<pattern id="dt${uid}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.2" fill="${m.dark}"/></pattern>
<radialGradient id="gl${uid}" cx="50%" cy="46%" r="60%"><stop offset="0" stop-color="${m.dark}"/><stop offset="1" stop-color="#0B1120" stop-opacity="0"/></radialGradient>
<linearGradient id="sh${uid}" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0.3" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.46" stop-color="#FFFFFF" stop-opacity="0.1"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
<linearGradient id="ho${uid}" x1="0" y1="0" x2="1" y2="0.55"><stop offset="0.15" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.28" stop-color="#FFFFFF" stop-opacity="0.1"/><stop offset="0.38" stop-color="#A855F7" stop-opacity="0.2"/><stop offset="0.47" stop-color="#3B82F6" stop-opacity="0.18"/><stop offset="0.56" stop-color="#10B981" stop-opacity="0.16"/><stop offset="0.65" stop-color="#FBBF24" stop-opacity="0.16"/><stop offset="0.8" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
</defs>
<rect width="${ART_W}" height="${ART_H}" fill="#0B1120"/>
<rect width="${ART_W}" height="${ART_H}" fill="url(#gl${uid})"/>
<rect width="${ART_W}" height="${ART_H}" fill="url(#dt${uid})"/>
<svg x="${(ART_W - e) / 2}" y="${(ART_H - e) / 2}" width="${e}" height="${e}" viewBox="0 0 48 48">${emblemBody(card.key, m.ink)}</svg>
${foil}
</svg>`;
}

function edgeXml(kind: string, uid: string): string {
  const m = KIND_COLOURS[kind] ?? KIND_COLOURS.luck!;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ed${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.light}"/><stop offset="0.38" stop-color="${m.mid}"/><stop offset="1" stop-color="${m.dark}"/></linearGradient></defs><rect width="${W}" height="${H}" rx="12" fill="url(#ed${uid})"/></svg>`;
}

/** Scales a 250 × 350 layout to `width`. */
function Scaled({ width, children }: { width: number; children: React.ReactNode }) {
  const s = width / W;
  return (
    <View style={{ width, height: width * 1.4 }}>
      <View style={[styles.base, { transform: [{ scale: s }], transformOrigin: 'top left' }]}>{children}</View>
    </View>
  );
}

export function PowerCard({ card, width = W }: { card: CardFace; width?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const edge = useMemo(() => edgeXml(card.kind, uid), [card.kind, uid]);
  const art = useMemo(() => artXml(card, uid), [card, uid]);
  const m = KIND_COLOURS[card.kind] ?? KIND_COLOURS.luck!;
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
        </View>
        <Text fixed style={styles.text}>{card.description}</Text>
        <Text fixed style={styles.footer} numberOfLines={1}>♛ {card.title}</Text>
      </View>
    </Scaled>
  );
}

/** The back of a card: what an opponent sees you holding. */
export function CardBack({ width = W }: { width?: number }) {
  const xml = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="bk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3F4F6"/><stop offset="0.38" stop-color="#9CA3AF"/><stop offset="1" stop-color="#374151"/></linearGradient><pattern id="bd" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.4" fill="#2A3443"/></pattern></defs><rect width="${W}" height="${H}" rx="12" fill="url(#bk)"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="8" fill="#111827"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="8" fill="url(#bd)"/><g transform="translate(70 100) scale(2.3)"><path d="M9 39L33 15M33 15l5-6-1 7zM39 39L15 15M15 15l-5-6 1 7z" fill="none" stroke="#D1D5DB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 33l8 8M33 41l8-8" stroke="#D1D5DB" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#FBBF24"/></g></svg>`;
  return (
    <Scaled width={width}>
      <SvgXml xml={xml} width={W} height={H} />
    </Scaled>
  );
}

const styles = StyleSheet.create({
  base: { position: 'absolute', left: 0, top: 0, width: W, height: H },
  inner: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderRadius: 8, backgroundColor: '#111827', padding: 10, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, letterSpacing: 0.5, color: '#F9FAFB', flexShrink: 1 },
  kind: { fontSize: 11, color: '#6B7280' },
  art: { width: ART_W + 2, height: ART_H + 2, borderRadius: 6, borderWidth: 1, overflow: 'hidden' },
  text: { fontSize: 13.5, lineHeight: 19, color: '#D1D5DB' },
  footer: { marginTop: 'auto', textAlign: 'right', fontSize: 9.5, color: '#6B7280', letterSpacing: 0.2 },
});
