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
  overrule: (s, c) => `<g transform="rotate(-38 22 20)"><rect x="10" y="7" width="24" height="12" rx="2.8" ${s}/><path d="M22 19v21" ${s} stroke-width="3"/></g><path d="M24 42.5h19M28 37h11" ${s}/><path d="M40 6l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="${c}"/>`,
  copycat: (s, _c) => `<rect x="7" y="12" width="16" height="24" rx="3" ${s}/><rect x="25" y="12" width="16" height="24" rx="3" ${s}/><path d="M15 21l-3 3 3 3M33 21l3 3-3 3" ${s} stroke-width="1.8"/>`,
};

/** The new cards of 2026-12-30 (the "Power cards and Lucky Lives" page), drawn the same way. */
const K = '#0B1120';
const NEW: Record<string, Draw> = {
 // three cards thrown in the air, and the sweep that threw them
 shuffle:(s,c)=>`<g ${s}><rect x="5.5" y="12" width="14" height="20" rx="2.5" transform="rotate(-26 12.5 22)"/><rect x="28.5" y="12" width="14" height="20" rx="2.5" transform="rotate(26 35.5 22)"/><rect x="17" y="4.5" width="14" height="20" rx="2.5" fill="${K}"/><path d="M24 11l2.6 3.5-2.6 3.5-2.6-3.5z" fill="${c}" stroke="none"/><path d="M9 37c7 7.5 22 8 29 .5M38.8 43.4l-.4-6.4-6.3.6"/></g>`,
 // a heart split by an old scar, stitched
 oldwounds:(s,c)=>`<g ${s}><path d="M24 42C11 32.5 5 25.5 5 17.2A9.7 9.7 0 0 1 24 13.5 9.7 9.7 0 0 1 43 17.2C43 25.5 37 32.5 24 42z"/><path d="M24 13.5l-4.5 6.5 7.5 5-6 6 3 11" stroke-width="2"/><path d="M12.5 18.5l5 3.5M30.5 19l5-3M12.5 26l5.5-1M30 28.5l5.5 1.5" stroke-width="2"/></g>`,
 // the power switch, in a ring of roles gone dark but one
 shutdown:(s,c)=>`<g ${s}><path d="M16.2 15.8a12.5 12.5 0 1 0 15.6 0" stroke-width="3.2"/><path d="M24 7v16" stroke-width="3.2"/><circle cx="24" cy="25.5" r="19.5" stroke-width="1.7" stroke-dasharray="14.4 6.020" stroke-dashoffset="3" opacity="0.55"/></g><path d="M24 25.5l3 4-3 4-3-4z" fill="${c}"/>`,
 // the apple, bitten
 tempt:(s,c)=>`<g ${s}><path d="M36.5 17.5C33.5 13.8 28 13.5 24 16.5 19 12.5 11 13.5 8.5 20.5 6 28.5 12 42.5 19 42.5c2 0 3.2-1.2 5-1.2s3 1.2 5 1.2c5 0 9.2-6.5 10.6-13a7 7 0 0 1-3.1-12z"/><path d="M24 16.5C24 11.5 25 8 28 5"/><path d="M23 9.5C18 10.5 14.5 8 13.5 4 18.5 3.5 22 5.5 23 9.5z" stroke-width="2"/></g><path d="M22.5 35c-4.3-3.2-6.3-5.5-6.3-8.2a3.2 3.2 0 0 1 6.3-1 3.2 3.2 0 0 1 6.3 1c0 2.7-2 5-6.3 8.2z" fill="${c}"/>`,
 // a boomerang on its way back
 payback:(s,c)=>`<g ${s}><g transform="rotate(-24 24 22)"><path d="M20 9.5Q24 4 28 9.5L44 30Q46 34 42.5 35.5 39.5 36.5 37 34L24 20.5 11 34Q8.5 36.5 5.5 35.5 2 34 4 30z"/><path d="M34.5 18l-4.8 5.2M39 23.7l-5 5.2M13.5 18l4.8 5.2M9 23.7l5 5.2" stroke-width="2"/></g><path d="M41 31.5c-3 8-10.5 12.5-19.5 11.5M27 37.5l-5.8 5.4 4.8 4" stroke-width="2.2"/></g>`,
 // a lotus opening under a clean spark
 purify:(s,c)=>`<g ${s}><path d="M24 40C13 41.5 6 37 3.5 28.5 7.5 27.3 10.5 27.5 13.2 28.8M24 40c11 1.5 18-3 20.5-11.5-4-1.2-7-1-9.7.3"/><path d="M24 40C15.5 37 11.5 30.5 12 21.5c3 .4 5.3 1.5 7.2 3.2M24 40c8.5-3 12.5-9.5 12-18.5-3 .4-5.3 1.5-7.2 3.2"/><path d="M24 40c-7.5-7-7.5-14.5 0-21.5 7.5 7 7.5 14.5 0 21.5z"/></g><path d="M24 2.5l1.7 5L30.7 9.2l-5 1.7L24 16l-1.7-5.1-5-1.7 5-1.7z" fill="${c}"/>`,
 // the ankh, on wings
 revive:(s,c)=>`<g ${s}><path d="M24 23C18.5 18.5 16.5 15.2 16.5 11.5a7.5 7.5 0 0 1 15 0C31.5 15.2 29.5 18.5 24 23z" stroke-width="2.8"/><path d="M24 23v20M17.5 26.5h13" stroke-width="2.8"/><path d="M13 27C7.5 26.5 4 22.5 3.5 15.5M14 32.5C9.5 32.3 6.5 30 5 26.5M16 38c-3.5 0-6-1.3-7.5-3.7M35 27c5.5-.5 9-4.5 9.5-11.5M34 32.5c4.5-.2 7.5-2.5 9-6M32 38c3.5 0 6-1.3 7.5-3.7" stroke-width="2"/></g>`,
 // one card locked, two let go
 keep:(s,c)=>`<g ${s}><rect x="3.5" y="16" width="13" height="20" rx="2.5" stroke-dasharray="3 4" stroke-width="2" transform="rotate(-10 10 26)" opacity="0.75"/><rect x="31.5" y="16" width="13" height="20" rx="2.5" stroke-dasharray="3 4" stroke-width="2" transform="rotate(10 38 26)" opacity="0.75"/><path d="M18 17v-5a6 6 0 0 1 12 0v5"/><rect x="13.5" y="17" width="21" height="25" rx="3" fill="${K}"/></g><circle cx="24" cy="27" r="3.2" fill="${c}"/><path d="M24 27l2.2 8h-4.4z" fill="${c}"/>`,
 // five in the hand for the last game
 decider:(s,c)=>{const card=(a: number)=>`<rect x="18" y="9" width="12" height="21" rx="2.2" fill="${K}" transform="rotate(${a} 24 50)"/>`;return `<g ${s}>${card(-34)}${card(34)}${card(-17)}${card(17)}${card(0)}</g><path d="M24 13.5l1.6 4.4 4.4 1.6-4.4 1.6L24 25.5l-1.6-4.4-4.4-1.6 4.4-1.6z" fill="${c}"/><path d="M11 39.5c8 3.5 18 3.5 26 0" ${s}/>`},
 // a chip with the blade through it
 allin:(s,c)=>{let t='';for(const a of [55,90,125,235,270,305]){const r=a*Math.PI/180;t+=`M${(24+13*Math.sin(r)).toFixed(2)} ${(25-13*Math.cos(r)).toFixed(2)}L${(24+18.5*Math.sin(r)).toFixed(2)} ${(25-18.5*Math.cos(r)).toFixed(2)}`}return `<g ${s}><circle cx="24" cy="25" r="18.5"/><path d="${t}" stroke-width="3.4"/><path d="M24 47L18.8 40V16h10.4V40z" fill="${K}" stroke="${K}" stroke-width="7"/><path d="M24 46.5L19.5 40V17h9V40z" fill="${K}"/><path d="M24 22.5V38" stroke-width="2"/><path d="M14.5 17h19M24 17V7.5" stroke-width="3"/></g><path d="M24 1l3.4 4L24 9l-3.4-4z" fill="${c}"/>`},

  // a heart with one taken out of it
  discard: (s, c) => `<g ${s}><path d="M24 42C11 32.5 5 25.5 5 17.2A9.7 9.7 0 0 1 24 13.5 9.7 9.7 0 0 1 43 17.2C43 25.5 37 32.5 24 42z"/></g><path d="M15.5 24.5h17" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`,
  // the skull
  suddendeath: (s, c) => `<g ${s}><path d="M24 4.5C13 4.5 6.5 11.8 6.5 21c0 5.8 2.7 10 6.8 12.5V40.5h21.4V33.5C38.8 31 41.5 26.8 41.5 21 41.5 11.8 35 4.5 24 4.5z"/><path d="M19.5 40.5v-5M24 40.5v-5M28.5 40.5v-5" stroke-width="2"/><path d="M24 26l-2 4.5h4z" stroke-width="2"/></g><circle cx="17" cy="21.5" r="4" fill="${c}"/><circle cx="31" cy="21.5" r="4" fill="${c}"/>`,
};

/** The emblem's inner markup for a 48 × 48 viewBox. */
export function emblemBody(key: string, colour: string, width = 2.4): string {
  const s = `fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  return (DRAW[key] ?? NEW[key] ?? DRAW.reroll!)(s, colour);
}
