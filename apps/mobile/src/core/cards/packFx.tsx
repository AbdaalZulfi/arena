import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

/**
 * What flies, glows and shines while a pack is scratched open (ScratchPack; owner 2027-01-01: "it just fights
 * back ... then it just goes crazy, and then shows, like a proper effect"). Everything here is drawn once and
 * only moved, turned and faded on the UI thread, so it keeps up with a finger on a phone.
 */

/** One thing thrown from the foil: where and when it left, how fast (points a second), how long it lives (ms). */
export interface Spark { x: number; y: number; vx: number; vy: number; at: number; life: number }
/** How many there can be at once; the oldest goes when a new one is thrown. */
export const SPARKS = 36;
export const noSparks = (): Spark[] => Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, at: -1, life: 1 }));

/** Every third is a chip of the foil, which tumbles; the others are streaks of light along their way. */
function OneSpark({ i, sparks, clock, colour }: { i: number; sparks: SharedValue<Spark[]>; clock: SharedValue<number>; colour: string }) {
  const chip = i % 3 === 0, size = chip ? 5 + (i % 4) : 2.5, long = chip ? size * 0.7 : 13 + (i % 5) * 3;
  const style = useAnimatedStyle(() => {
    const s = sparks.value[i]!, age = clock.value - s.at;
    if (s.at < 0 || age < 0 || age > s.life) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0rad' }, { scale: 1 }] };
    const t = age / 1000, pull = chip ? 900 : 420, part = age / s.life;
    return {
      opacity: 1 - part * part,
      transform: [
        { translateX: s.x + s.vx * t - long / 2 },
        { translateY: s.y + s.vy * t + (pull * t * t) / 2 - size / 2 },
        { rotate: `${chip ? t * (i % 2 ? 9 : -9) + i : Math.atan2(s.vy + pull * t, s.vx)}rad` },
        { scale: 1 - part * 0.6 },
      ],
    };
  });
  return <Animated.View style={[styles.at, { width: long, height: size, borderRadius: chip ? 0.5 : size, backgroundColor: chip ? (i % 2 ? '#E5E7EB' : '#9CA3AF') : colour }, style]} />;
}

export const Sparks = memo(function Sparks({ sparks, clock, colour }: { sparks: SharedValue<Spark[]>; clock: SharedValue<number>; colour: string }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{Array.from({ length: SPARKS }, (_, i) => <OneSpark key={i} i={i} sparks={sparks} clock={clock} colour={colour} />)}</View>;
});

/** The same "chance" every time a thing is drawn again, so nothing jumps. */
const dice = (seed: number) => () => {
  // mulberry32: neighbouring seeds must not give neighbouring numbers, or everything flies out along one line.
  seed = (seed + 0x6d2b79f5) | 0;
  let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
};

/** Light pushing out from behind the pack: fainter than the kind's colour at first, swelling as it heats and beating like a heart. */
export const Swell = memo(function Swell({ width, height, colour, heat, rage, cover, clock }: { width: number; height: number; colour: string; heat: SharedValue<number>; rage: SharedValue<number>; cover: SharedValue<number>; clock: SharedValue<number> }) {
  const w = width * 1.9, h = height * 1.6, id = `sw${colour.slice(1)}`;
  const style = useAnimatedStyle(() => {
    // The beat quickens in steps, not smoothly: a changing speed on a running clock would make it jump about.
    const pace = heat.value > 0.7 ? 0.016 : heat.value > 0.35 ? 0.01 : 0.006, beat = 0.5 + 0.5 * Math.sin(clock.value * pace);
    return {
      opacity: cover.value * Math.min(1, heat.value * (0.62 + 0.28 * beat) + 0.4 * rage.value),
      transform: [{ scale: 0.8 + 0.16 * heat.value + 0.04 * beat * heat.value + 0.3 * rage.value }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.at, { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h }, style]}>
      <SvgXml width={w} height={h} xml={`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><radialGradient id="${id}" cx="50%" cy="50%" r="50%"><stop offset="0.3" stop-color="${colour}" stop-opacity="0.95"/><stop offset="0.62" stop-color="${colour}" stop-opacity="0.4"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/></svg>`} />
    </Animated.View>
  );
});

/**
 * The foil as it goes: fine glitter thrown off the whole card at once, quick at first and then hanging in the
 * air as it turns over and falls (never cracked into blocks: owner 2027-01-01, "done very poorly").
 */
const GLITTER = 56, SILVERS = ['#FFFFFF', '#E5E7EB', '#CBD5E1', '#F3F4F6'];
function OneGlint({ i, width, height, colour, burst }: { i: number; width: number; height: number; colour: string; burst: SharedValue<number> }) {
  const roll = dice(i * 104729 + 31);
  const x0 = roll() * width, y0 = roll() * height, ax = x0 - width / 2, ay = y0 - height / 2, far = Math.hypot(ax, ay) || 1;
  const push = width * (0.35 + roll() * 0.95), dx = (ax / far) * push, dy = (ay / far) * push - height * 0.08, fall = height * (0.12 + roll() * 0.3);
  const size = 2.5 + roll() * 4.5, long = size * (1 + roll() * 1.6), turns = 5 + roll() * 12, tilt = roll() * 6, last = 0.65 + roll() * 0.35;
  const style = useAnimatedStyle(() => {
    const t = burst.value / last;
    if (t <= 0 || t >= 1) return { opacity: 0, transform: [{ translateX: x0 }, { translateY: y0 }, { rotate: '0rad' }, { scaleY: 1 }] };
    const out = 1 - Math.pow(1 - t, 4);
    return {
      opacity: t < 0.5 ? 1 : (1 - t) * 2,
      transform: [{ translateX: x0 + dx * out }, { translateY: y0 + dy * out + fall * t * t }, { rotate: `${tilt + turns * 0.35 * t}rad` }, { scaleY: Math.cos(tilt + turns * t) }],
    };
  });
  return <Animated.View style={[styles.at, { width: long, height: size, borderRadius: 0.5, backgroundColor: i % 3 === 0 ? colour : SILVERS[i % SILVERS.length] }, style]} />;
}
export const Glitter = memo(function Glitter({ width, height, colour, burst }: { width: number; height: number; colour: string; burst: SharedValue<number> }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{Array.from({ length: GLITTER }, (_, i) => <OneGlint key={i} i={i} width={width} height={height} colour={colour} burst={burst} />)}</View>;
});

/**
 * What fills the whole screen behind the card once it is out (owner 2027-01-01: "effects going crazy, in the
 * background ... based on whether it's rare or legendary"): a legendary rains gold, with embers rising through
 * it; a rare sends up embers in the kind's colour. `storm` is how much of it shows.
 */
function OneMote({ i, width, height, clock, storm, colours, rain }: { i: number; width: number; height: number; clock: SharedValue<number>; storm: SharedValue<number>; colours: string[]; rain: boolean }) {
  const roll = dice(i * 7919 + 13), falls = rain && i % 3 !== 0;
  const x0 = roll() * width, drift = (roll() - 0.5) * 90, period = (falls ? 1500 : 1900) + roll() * 1500, phase = roll() * period, spin = 2 + roll() * 7;
  const w = falls ? 6 + roll() * 6 : 2 + roll() * 2.5, h = falls ? 9 + roll() * 10 : 10 + roll() * 22;
  const style = useAnimatedStyle(() => {
    if (storm.value <= 0.01) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0rad' }, { scaleX: 1 }] };
    const t = ((clock.value + phase) % period) / period;
    return {
      opacity: Math.min(1, storm.value * Math.sin(Math.PI * t) * 1.5),
      transform: [
        { translateX: x0 + drift * t + Math.sin(t * 7 + i) * 9 },
        { translateY: falls ? -30 + (height + 60) * t : height * (1.05 - 1.1 * t) },
        { rotate: falls ? `${spin * t + i}rad` : `${drift * 0.003}rad` },
        // A chip of gold turns over as it falls, so it blinks.
        { scaleX: falls ? Math.cos(t * spin * 4 + i) : 1 },
      ],
    };
  });
  return <Animated.View style={[styles.at, { width: w, height: h, borderRadius: falls ? 1 : w, backgroundColor: colours[i % colours.length] }, style]} />;
}
export const Storm = memo(function Storm({ width, height, clock, storm, colours, rain }: { width: number; height: number; clock: SharedValue<number>; storm: SharedValue<number>; colours: string[]; rain: boolean }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>{Array.from({ length: rain ? 64 : 26 }, (_, i) => <OneMote key={i} i={i} width={width} height={height} clock={clock} storm={storm} colours={colours} rain={rain} />)}</View>;
});

/** A ring of light that runs out from the card as `burst` goes by, `after` of the way in. */
export function Ring({ size, top, colour, after, burst }: { size: number; top: number; colour: string; after: number; burst: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (burst.value - after) / 0.6)), out = 1 - (1 - t) * (1 - t) * (1 - t);
    return { opacity: t > 0 ? 1 - t : 0, transform: [{ scale: 0.3 + 2.6 * out }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.at, styles.ring, { top, width: size, height: size, borderRadius: size / 2, borderColor: colour }, style]} />;
}

/** What shows through the scratches: light in the kind's colour, never the card, so the rarity is a surprise. */
export function lightXml(w: number, h: number, c: { light: string; mid: string; dark: string }): string {
  let rays = '';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, wide = 0.05 + (i % 3) * 0.02;
    rays += `<path d="M${w / 2} ${h / 2}L${(w / 2 + Math.cos(a - wide) * h).toFixed(1)} ${(h / 2 + Math.sin(a - wide) * h).toFixed(1)}L${(w / 2 + Math.cos(a + wide) * h).toFixed(1)} ${(h / 2 + Math.sin(a + wide) * h).toFixed(1)}Z" fill="${c.light}" opacity="${i % 2 ? 0.14 : 0.26}"/>`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><radialGradient id="pl" cx="50%" cy="50%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.16" stop-color="${c.light}"/><stop offset="0.5" stop-color="${c.mid}"/><stop offset="1" stop-color="${c.dark}"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#pl)"/>${rays}</svg>`;
}

/** The rays behind the card once it is out. */
export function raysXml(size: number, colour: string, strong: number): string {
  // Named by its colour: in a browser two drawings on one page share their names, and the first would paint both.
  const c = size / 2, id = `pr${colour.slice(1)}`;
  let rays = '';
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, wide = i % 2 ? 0.035 : 0.06;
    rays += `M${c} ${c}L${(c + Math.cos(a - wide) * c).toFixed(1)} ${(c + Math.sin(a - wide) * c).toFixed(1)}L${(c + Math.cos(a + wide) * c).toFixed(1)} ${(c + Math.sin(a + wide) * c).toFixed(1)}Z`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${c}" cy="${c}" r="${c}"><stop offset="0.25" stop-color="${colour}" stop-opacity="${strong}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><circle cx="${c}" cy="${c}" r="${c}" fill="url(#${id})" opacity="0.5"/><path d="${rays}" fill="url(#${id})"/></svg>`;
}
export const Drawn = memo(function Drawn({ xml, width, height }: { xml: string; width: number; height: number }) {
  return <SvgXml xml={xml} width={width} height={height} />;
});

const styles = StyleSheet.create({ at: { position: 'absolute', left: 0, top: 0 }, clip: { overflow: 'hidden' }, ring: { borderWidth: 5 } });
