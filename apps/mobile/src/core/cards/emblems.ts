/**
 * The power cards' emblems (the "Arena title powers" canvas), as SVG markup on a 48 × 48 grid. s: the
 * stroke attributes; c: the ink colour. Drawn with react-native-svg's SvgXml, the same on phones and web.
 */
type Draw = (s: string, c: string) => string;

const DRAW: Record<string, Draw> = {
  reroll: (s, c) => `<g transform="rotate(-12 24 24)"><rect x="10" y="10" width="28" height="28" rx="5" ${s}/><circle cx="17" cy="17" r="2.6" fill="${c}"/><circle cx="24" cy="24" r="2.6" fill="${c}"/><circle cx="31" cy="31" r="2.6" fill="${c}"/></g>`,
  fourth: (s, c) => `<rect x="6" y="14" width="17" height="25" rx="3" ${s}/><rect x="14" y="11" width="17" height="25" rx="3" fill="#111827" stroke="${c}" stroke-width="2.4"/><rect x="23" y="8" width="18" height="26" rx="3" fill="#111827" stroke="${c}" stroke-width="2.4"/><path d="M32 15v12M26 21h12" ${s}/>`,
  peek: (s, c) => `<path d="M4 24C12 12 36 12 44 24C36 36 12 36 4 24Z" ${s}/><circle cx="24" cy="24" r="6.5" ${s}/><circle cx="24" cy="24" r="2.5" fill="${c}"/>`,
  steal: (s, c) => `<rect x="5" y="10" width="20" height="28" rx="3" stroke-dasharray="3 4" ${s}/><rect x="15" y="10" width="20" height="28" rx="3" fill="#111827" stroke="${c}" stroke-width="2.4" transform="rotate(10 25 24)"/><path d="M30 24h14M38 18l6 6-6 6" ${s}/>`,
  swap: (s, _c) => `<rect x="5" y="15" width="14" height="20" rx="2.5" ${s}/><rect x="29" y="15" width="14" height="20" rx="2.5" ${s}/><path d="M12 11C16 4 32 4 36 11M32 10.5l4 .5.5-4M36 39C32 46 16 46 12 39M16 39.5l-4-.5-.5 4" ${s}/>`,
  call: (s, c) => `<circle cx="24" cy="27" r="16" ${s}/><path d="M24 27L13 21M24 27L35 21M24 27V43M24 27L13 37M24 27L35 37" ${s} stroke-width="1.6"/><path d="M24 3l-6 9h12z" fill="${c}"/>`,
  veto: (s, _c) => `<circle cx="24" cy="24" r="17" ${s}/><path d="M12 12L36 36" ${s}/><path d="M24 15l7 9-7 9-7-9z" ${s} stroke-width="1.8"/>`,
  redo: (s, _c) => `<path d="M14 15A14 14 0 1 1 10.5 28" ${s}/><path d="M7 10l7 5-7 5" ${s}/><path d="M22 18h4v14M21 32h9" ${s} stroke-width="2"/>`,
  shield: (s, _c) => `<path d="M24 5l15 5.5V23c0 9.5-7 16.5-15 20-8-3.5-15-10.5-15-20V10.5z" ${s}/><path d="M17 29v-9l4 4.5 3-6.5 3 6.5 4-4.5v9z" ${s} stroke-width="2"/>`,
  freeze: (s, _c) => `<path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19" ${s}/><path d="M19 8l5 4 5-4M19 40l5-4 5 4M6 20l6-.5 2-5.5M42 28l-6 .5-2 5.5M6 28l6 .5 2 5.5M42 20l-6-.5-2-5.5" ${s} stroke-width="2"/>`,
  rampage: (s, _c) => `<path d="M14 19l3.5-9 6.5 5 6.5-5 3.5 9z" ${s} stroke-width="2"/><path d="M13 40l5-14M20 40l5-14M27 40l5-14M34 40l5-14" ${s}/>`,
  mirror: (s, _c) => `<path d="M24 6v36" ${s} stroke-width="2.8"/><path d="M6 14l14 8M20 22l-12 8" ${s}/><path d="M10 29l-2 1 1 3" ${s} stroke-width="2"/><path d="M30 10l12 6v16l-12 6" ${s} stroke-dasharray="2 4"/>`,
  ward: (s, c) => `<polygon points="24,5 40,14 40,34 24,43 8,34 8,14" ${s}/><polygon points="24,14 32,19 32,29 24,34 16,29 16,19" ${s} stroke-width="1.8"/><circle cx="24" cy="24" r="2.6" fill="${c}"/>`,
  sabotage: (s, _c) => `<rect x="12" y="8" width="24" height="32" rx="3" ${s}/><path d="M18 18l12 12M30 18L18 30" ${s}/>`,
  taunt: (s, _c) => `<path d="M8 20v8h6l14 8V12l-14 8z" ${s}/><path d="M34 18c3 3 3 9 0 12M38 14c5 5 5 15 0 20" ${s}/>`,
  challenge: (s, _c) => `<path d="M10 38L34 14M34 14l4-6M38 38L14 14M14 14l-4-6" ${s}/><path d="M8 32l8 8M32 40l8-8" ${s}/>`,
  secondwind: (s, _c) => `<path d="M8 18h22a6 6 0 1 0-6-6M8 26h28a6 6 0 1 1-6 6M8 34h12" ${s}/>`,
  clutch: (s, c) => `<g transform="rotate(-10 24 28)"><rect x="12" y="16" width="24" height="24" rx="4" ${s}/><circle cx="24" cy="28" r="2.6" fill="${c}"/></g><path d="M15 12l3-6 6 4 6-4 3 6" ${s} stroke-width="2"/>`,
  // The spell cards: a spell is a four-point spark. Struck out; sealed on an order; two of them.
  spellban: (s, _c) => `<circle cx="24" cy="24" r="17" ${s}/><path d="M24 13l2.8 8.2L35 24l-8.2 2.8L24 35l-2.8-8.2L13 24l8.2-2.8z" ${s} stroke-width="1.8"/><path d="M36 12L12 36" ${s}/>`,
  edict: (s, c) => `<rect x="11" y="6" width="26" height="36" rx="3" ${s}/><path d="M17 14h14M17 20h14" ${s} stroke-width="2"/><path d="M24 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${c}"/>`,
  twinspell: (s, _c) => `<path d="M15 9l2.7 8.3L26 20l-8.3 2.7L15 31l-2.7-8.3L4 20l8.3-2.7z" ${s}/><path d="M33 19l2.5 7.5L43 29l-7.5 2.5L33 39l-2.5-7.5L23 29l7.5-2.5z" ${s}/>`,
  // The answers to a card they play on themselves: it changes hands; a no-entry sign; a drop that takes its share.
  switcheroo: (s, _c) => `<g ${s}><rect x="6" y="7" width="15" height="21" rx="2.5" stroke-dasharray="3 4"/><rect x="27" y="20" width="15" height="21" rx="2.5"/><path d="M22 12c8 0 12.5 2.5 12.5 8M30.5 16.5l4 4 4-4"/></g>`,
  deny: (s, _c) => `<g ${s}><path d="M17 6h14l11 11v14L31 42H17L6 31V17z"/><path d="M15 24h18" stroke-width="3.4"/></g>`,
  leech: (s, _c) => `<g ${s}><path d="M24 6c-7 10-11 16-11 22a11 11 0 0 0 22 0c0-6-4-12-11-22z"/><path d="M24 23v10M19 28h10" stroke-width="2.8"/></g>`,
  // A weight; a flag that still stands; an armoured fist; chevrons climbing from a dot.
  deadweight: (s, _c) => `<g ${s}><path d="M15 18h18l6 22H9z"/><path d="M19 18a5 5 0 0 1 10 0"/><path d="M19 30h10" stroke-width="2"/></g>`,
  laststand: (s, _c) => `<g ${s}><path d="M15 42V7"/><path d="M15 9h21l-6 7 6 7H15"/><path d="M8 42h22"/></g>`,
  gauntlet: (s, _c) => `<g ${s}><path d="M16 42V30l-4-6V14a3 3 0 0 1 6 0v6h2V9a3 3 0 0 1 6 0v11h2V11a3 3 0 0 1 6 0v9h2v-5a3 3 0 0 1 6 0v11l-4 6v10z" stroke-width="2.2"/><path d="M16 36h22" stroke-width="2"/></g>`,
  underdog: (s, c) => `<g ${s}><path d="M10 30l14-11 14 11M10 20l14-11 14 11"/></g><circle cx="24" cy="39" r="2.6" fill="${c}"/>`,
  // A card torn down the middle and stitched whole again.
  unbroken: (s, _c) => `<rect x="12" y="7" width="24" height="34" rx="3" ${s}/><path d="M25 7l-4 9 6 7-6 8 3 10" ${s} stroke-width="1.8"/><path d="M18 15h10M20 24h10M17 33h10" ${s} stroke-width="2"/>`,
  copycat: (s, _c) => `<rect x="7" y="12" width="16" height="24" rx="3" ${s}/><rect x="25" y="12" width="16" height="24" rx="3" ${s}/><path d="M15 21l-3 3 3 3M33 21l3 3-3 3" ${s} stroke-width="1.8"/>`,
};

/** The emblem's inner markup for a 48 × 48 viewBox. */
export function emblemBody(key: string, colour: string, width = 2.4): string {
  const s = `fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  return (DRAW[key] ?? DRAW.reroll!)(s, colour);
}
