/**
 * The MLBB guide (PLAN.md 8.9): which of a hero's skills an item, emblem or talent powers, worked out
 * from the game's own skill texts and our short catalogue. Nothing here is written per hero: a hero the
 * sync brings in tomorrow is read the same way. These are rules of thumb read from text, not tested
 * fights, so the words say "powers" and "wasted", never a chance of winning.
 */

/** A skill as the API sends it (the game's own words). */
export interface GuideSkillSource {
  slot: number;
  name: string;
  cooldown: string;
  description: string;
  iconAt?: string | null;
}

export interface GuideTags {
  /** Set off by a basic attack. */
  hit?: string | null;
  /** The basic attack after a skill. */
  weave?: string | null;
  /** The first basic attack of a fight. */
  open?: string | null;
  /** Set off by a skill that hits. */
  skillHit?: string | null;
  /** Set off by magic damage. */
  magicHit?: string | null;
  /** About the ultimate. */
  ult?: string | null;
  /** True of every damaging skill. */
  all?: string | null;
  /** Needs several big hits in a few seconds; says so. */
  burst?: string | null;
  /** Does nothing in 1v1; says why. */
  dead?: string | null;
  /** Makes heals (and shields, unless healOnly) this many percent bigger. */
  heal?: number | null;
  /** Its effect is gone after this many seconds. */
  fade?: number | null;
  healOnly?: boolean | null;
  needsHeal?: boolean | null;
  defence?: boolean | null;
  sameForAll?: boolean | null;
}

export type GuideKind = "ITEM" | "EMBLEM" | "TALENT_1" | "TALENT_2" | "TALENT_3";

/** An item, emblem or talent from the catalogue. */
export interface GuideThing {
  key: string;
  name: string;
  kind: string;
  category?: string | null;
  price?: number | null;
  text: string;
  stats: Record<string, number>;
  tags: GuideTags;
  iconAt?: string | null;
}

export interface GuidePair {
  a: string;
  b: string;
  good: boolean;
  why: string;
}

export type GuideDamage = "" | "m" | "p" | "t";

export interface GuideSkill {
  slot: number;
  name: string;
  kind: "Passive" | "Skill" | "Ultimate";
  /** How the skill is called everywhere: "Passive", "Skill 1", "Skill 2", "Ultimate" (owner 2026-12-25: names alone get confusing). */
  label: string;
  /** Seconds; 0 when the game gives none. */
  cooldown: number;
  /** What the skill grows with: its own ratio of attack, attack from items, magic power, health, defence. */
  scales: { pa?: number; xpa?: number; mp?: number; hp?: number; def?: number };
  /** The text says it counts as a basic attack or carries attack effects. */
  countsAsBasic: boolean;
  mentionsBasic: boolean;
  heals: boolean;
  shields: boolean;
  damage: GuideDamage;
  description: string;
  iconAt: string | null;
}

export interface GuideHero {
  heroId: number;
  name: string;
  role: string;
  /** Mostly magic power. */
  magic: boolean;
  /** How much the hero lives on basic attacks: 0 skills only, 1 some, 2 mostly. */
  basic: 0 | 1 | 2;
  /** Moonton's own words for the hero ("Burst", "Regen", ...), as the sync stored them. */
  specialities: string[];
  /** Tries to kill in one combo: Moonton calls the hero Burst or Finisher. */
  burst: boolean;
  /** A lot of health: a Tank, or Moonton's durability of 80 and up. */
  tank: boolean;
  skills: GuideSkill[];
}

/** A skill by its slot with its name in quotes: Skill 1 “Sweep”. */
export function skillName(skill: { label: string; name: string }): string {
  return `${skill.label} “${skill.name}”`;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

function readScales(text: string): GuideSkill["scales"] {
  const out: GuideSkill["scales"] = {};
  for (const m of text.matchAll(/\(\+\s*([\d.]+)\s*(%?)([^()]*?)\)/g)) {
    const of = m[3] ?? "";
    const value = Number(m[1]);
    // "(+8% of the target's Max HP)" is about them, not about what you build.
    if (!Number.isFinite(value) || /target|enem/i.test(of)) continue;
    const key = /Magic Power/i.test(of)
      ? "mp"
      : /Physical Attack/i.test(of)
        ? /Extra/i.test(of)
          ? "xpa"
          : "pa"
        : /(Max|Total|Extra) HP/i.test(of) && !/Lost/i.test(of)
          ? "hp"
          : /Defense/i.test(of)
            ? "def"
            : null;
    if (!key) continue;
    const percent = m[2] === "%" || (key === "hp" && value >= 1);
    const ratio = round3(percent ? value / 100 : value);
    out[key] = Math.max(out[key] ?? 0, ratio);
  }
  return out;
}

/** One skill's traits from the game's text. */
export function readSkill(source: GuideSkillSource, index: number, count: number): GuideSkill {
  const text = source.description.replace(/\s+/g, " ").trim();
  const cd = Number(/CD:\s*([\d.]+)/.exec(source.cooldown)?.[1] ?? 0);
  const kind = /(Magic|Physical|True) Damage/.exec(text)?.[1];
  return {
    slot: source.slot,
    name: source.name,
    kind: index === 0 ? "Passive" : index === count - 1 ? "Ultimate" : "Skill",
    label: index === 0 ? "Passive" : index === count - 1 ? "Ultimate" : `Skill ${index}`,
    cooldown: Number.isFinite(cd) ? cd : 0,
    scales: readScales(text),
    countsAsBasic: /attack effects?|Basic Attack Damage|(counts?|considered|treated) as (a )?Basic Attack/i.test(text),
    mentionsBasic: /Basic Attack/i.test(text),
    heals: /(recover|restor|regenerat|heal)[^!?;]{0,60}\bHP\b/i.test(text),
    shields: /\bshield\b/i.test(text),
    damage: kind === "Magic" ? "m" : kind === "Physical" ? "p" : kind === "True" ? "t" : "",
    description: text,
    iconAt: source.iconAt ?? null,
  };
}

/** At most this many skills on a page; a hero with more (several forms) keeps the ones that do something. */
const MAX_SKILLS = 6;

export function readHero(input: {
  heroId: number;
  name: string;
  role: string;
  skills: readonly GuideSkillSource[];
  specialities?: readonly string[] | null;
  durability?: number | null;
}): GuideHero {
  const sorted = [...input.skills].sort((a, b) => a.slot - b.slot);
  const all = sorted.map((s, i) => readSkill(s, i, sorted.length));
  const skills =
    all.length <= MAX_SKILLS
      ? all
      : all.filter((s) => s.cooldown > 0 || Object.keys(s.scales).length > 0 || s.countsAsBasic).slice(0, MAX_SKILLS);
  const grows = (k: keyof GuideSkill["scales"]) => all.filter((s) => s.scales[k] !== undefined).length;
  const physical = grows("pa") + grows("xpa");
  const magic =
    grows("mp") > physical ||
    (physical === 0 && all.filter((s) => s.damage === "m").length > all.filter((s) => s.damage === "p").length);
  const mentions = all.filter((s) => s.mentionsBasic).length;
  const basic: 0 | 1 | 2 =
    /Marksman/i.test(input.role) || mentions >= 3 ? 2 : mentions >= 2 || (mentions >= 1 && /Fighter|Assassin/i.test(input.role)) ? 1 : 0;
  const specialities = [...(input.specialities ?? [])];
  return {
    heroId: input.heroId,
    name: input.name,
    role: input.role,
    magic,
    basic,
    specialities,
    burst: specialities.some((s) => /^(burst|finisher)$/i.test(s.trim())),
    tank: /^tank/i.test(input.role) || (input.durability ?? 0) >= 80,
    skills,
  };
}

export interface GuideRow {
  /** The skill's slot; null for the hero's basic attacks. */
  slot: number | null;
  name: string;
  /** "Skill 1" and so on; null for the hero's basic attacks. */
  label: string | null;
  /** This thing does something for it. */
  on: boolean;
  /** The reason that matters most, one short sentence. */
  text: string;
  weight: number;
}

export interface GuideMatch {
  rows: GuideRow[];
  /** Reasons it does nothing here. */
  waste: string[];
  /** Reasons most of it does nothing here. */
  part: string[];
  /** Higher fits better; 0 when wasted. Only good for ordering one hero's list. */
  score: number;
  lit: number;
  of: number;
  /** The row it helps most. */
  best: GuideRow | null;
  /** How much of it is made for basic attacks. */
  forHits: number;
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const BASIC_WEIGHT = [0.15, 0.45, 1.5] as const;

type Reason = [text: string, weight: number];

/** A row's name as it is shown: Skill 1 “Sweep”, or Basic attacks. */
export function rowName(row: { label: string | null; name: string }): string {
  return row.label ? skillName({ label: row.label, name: row.name }) : row.name;
}

function close(slot: number | null, name: string, label: string | null, reasons: Reason[]): GuideRow {
  const weight = reasons.reduce((sum, r) => sum + r[1], 0);
  const top = [...reasons].sort((a, b) => b[1] - a[1])[0];
  return { slot, name, label, on: reasons.length > 0, text: top ? top[0] : "", weight };
}

/** What one item, emblem or talent does for one hero, skill by skill. */
export function match(hero: GuideHero, thing: GuideThing): GuideMatch {
  const st = thing.stats;
  const tags = thing.tags;
  const stat = (k: string) => st[k] ?? 0;
  const mp = stat("mp") + (hero.magic ? stat("aa") : 0);
  const ad = stat("ad") + (hero.magic ? 0 : stat("aa"));
  const vamp = stat("sv") + stat("hl");
  const steal = stat("ls") + stat("hl");
  const magicSkills = hero.skills.filter((s) => s.damage === "m" && s.kind !== "Passive");
  const damaging = hero.skills.filter((s) => s.damage !== "");
  const anyCounts = hero.skills.some((s) => s.countsAsBasic);
  const usesBasic = hero.basic > 0 || anyCounts;
  const rows: GuideRow[] = [];

  for (const s of hero.skills) {
    const r: Reason[] = [];
    if (tags.hit && s.countsAsBasic) r.push(["Counts as a basic attack, so it sets this off.", 1.5]);
    if (tags.heal && (s.heals || (s.shields && !tags.healOnly))) {
      r.push([`${s.heals ? "Its heal" : "Its shield"} gets ${tags.heal}% bigger.`, tags.heal / 25]);
    }
    if (tags.skillHit && s.damage && s.kind !== "Passive") r.push([tags.skillHit, s.cooldown > 0 && s.cooldown <= 6 ? 1.2 : 0.6]);
    if (tags.magicHit && s.damage === "m" && s.kind !== "Passive" && (!tags.fade || (s.cooldown > 0 && s.cooldown <= tags.fade + 1))) {
      r.push([tags.magicHit, 0.8]);
    }
    if (tags.ult && s.kind === "Ultimate") r.push([tags.ult, 0.8]);
    const byMagic = mp && s.scales.mp ? mp * s.scales.mp : 0;
    const byAttack = ad ? ad * Math.max(s.scales.pa ?? 0, s.scales.xpa ?? 0) : 0;
    const byHealth = stat("hp") && s.scales.hp ? stat("hp") * s.scales.hp : 0;
    if (byMagic >= 3) r.push([`${num(mp)} magic power adds ${num(byMagic)}.`, Math.min(2, byMagic / 60)]);
    if (byAttack >= 3) r.push([`${num(ad)} attack adds ${num(byAttack)}.`, Math.min(2, byAttack / 60)]);
    if (byHealth >= 5) r.push([`${num(stat("hp"))} health adds ${num(byHealth)}.`, Math.min(2, byHealth / 60)]);
    if (stat("cdr") && s.cooldown > 0) {
      const sooner = (s.cooldown * stat("cdr")) / 100;
      if (sooner >= 0.3) r.push([`Ready ${sooner.toFixed(1)}s sooner.`, stat("cdr") * 0.035]);
    }
    if (tags.all && s.damage) r.push([tags.all, 0.5]);
    if (vamp && s.damage) r.push([`Heals you for ${vamp}% of its damage.`, vamp * 0.04]);
    rows.push(close(s.slot, s.name, s.label, r));
  }

  {
    const w = BASIC_WEIGHT[hero.basic];
    const r: Reason[] = [];
    if (usesBasic && tags.hit) r.push([tags.hit, 2 * w]);
    if (tags.weave) r.push([tags.weave, 1.2 * w]);
    if (usesBasic && tags.open) r.push([tags.open, 0.8 * w]);
    if (ad) r.push([`${num(ad)} attack on every hit.`, (ad / 60) * w]);
    if (usesBasic && stat("as")) r.push([`${stat("as")}% more hits.`, (stat("as") / 15) * w]);
    if (usesBasic && stat("crit")) r.push([`1 hit in ${Math.round(100 / stat("crit"))} deals double.`, (stat("crit") / 15) * w]);
    if (usesBasic && steal) r.push([`Each hit heals ${steal}% of its damage.`, (steal / 10) * w]);
    rows.push(close(null, "Basic attacks", null, r));
  }

  const waste: string[] = [];
  const part: string[] = [];
  const grows = (k: keyof GuideSkill["scales"]) => hero.skills.some((s) => s.scales[k] !== undefined);
  if (stat("mp") > 0 && !grows("mp")) waste.push(`No ${hero.name} skill uses magic power.`);
  if (stat("ad") > 0 && !grows("pa") && !grows("xpa") && hero.basic < 2) waste.push(`No ${hero.name} skill uses attack.`);
  if (tags.magicHit && magicSkills.length === 0) waste.push(`It needs magic damage. ${hero.name} has none.`);
  else if (tags.fade && !magicSkills.some((s) => s.cooldown > 0 && s.cooldown <= (tags.fade ?? 0) + 1)) {
    waste.push(`Its effect fades in ${tags.fade} seconds. ${hero.name} hits too slowly.`);
  }
  if (tags.needsHeal && !hero.skills.some((s) => s.heals || s.shields)) waste.push("It needs a heal or shield skill.");
  if (tags.burst && damaging.filter((s) => s.cooldown > 0 && s.cooldown <= 5).length < 2 && !anyCounts) waste.push(tags.burst);
  if (tags.dead) waste.push(tags.dead);
  const forHits = stat("as") + stat("crit") * 1.5 + stat("ls") * 1.5 + (tags.hit ? 30 : 0);
  if (!usesBasic && forHits > 30 && waste.length === 0) {
    (ad || mp ? part : waste).push(`Made for basic attacks. ${hero.name} fights with skills.`);
  }

  let score = rows.reduce((sum, r) => sum + r.weight, 0);
  if (part.length) score *= 0.3;
  if (waste.length) score = 0;
  const lit = rows.filter((r) => r.on);
  const best = [...lit].sort((a, b) => b.weight - a.weight)[0] ?? null;
  return { rows, waste, part, score, lit: lit.length, of: rows.length, best, forHits };
}

export interface GuideVerdict {
  /** In the poster face, so already in capitals. */
  title: string;
  reason: string;
  bad: boolean;
}

export function verdict(hero: GuideHero, thing: GuideThing, m: GuideMatch): GuideVerdict {
  if (m.waste.length) return { title: "WASTED", reason: m.waste[0] ?? "", bad: true };
  if (m.part.length) return { title: "HALF WASTED", reason: m.part[0] ?? "", bad: true };
  if (m.lit) return { title: `POWERS ${m.lit} OF ${m.of}`, reason: `${thing.kind === "ITEM" ? (thing.category ? `${thing.category} item` : "Item") : kindName(thing.kind)}.`, bad: false };
  if (thing.tags.defence) return { title: "DEFENCE", reason: `It keeps ${hero.name} alive.`, bad: false };
  return { title: "SAME ON EVERY HERO", reason: "", bad: false };
}

/** "Attack item, 2,180 gold." or "Main talent." */
export function label(thing: GuideThing): string {
  if (thing.kind === "ITEM") {
    const kind = thing.category ? `${thing.category} item` : "Item";
    return thing.price ? `${kind}, ${thing.price.toLocaleString("en-US")} gold.` : `${kind}.`;
  }
  return `${kindName(thing.kind)}.`;
}

export function kindName(kind: string): string {
  return kind === "EMBLEM" ? "Emblem" : kind === "TALENT_1" ? "First talent" : kind === "TALENT_2" ? "Second talent" : kind === "TALENT_3" ? "Main talent" : "Item";
}

/** The one line under a thing in a hero's list. */
export function why(hero: GuideHero, thing: GuideThing, m: GuideMatch): string {
  return (
    m.waste[0] ??
    m.part[0] ??
    (m.best ? `${rowName(m.best)}: ${m.best.text}` : thing.tags.defence ? `It keeps ${hero.name} alive.` : thing.text)
  );
}

const GROWS: Record<string, string> = { pa: "attack", xpa: "attack from items", mp: "magic power", hp: "health", def: "defence" };

/** The one line under a skill: what it grows with. */
export function skillLine(skill: GuideSkill): string {
  const out: string[] = [];
  const grows = Object.keys(skill.scales).map((k) => GROWS[k]).filter((w): w is string => !!w);
  if (grows.length) out.push(`Grows with ${grows.slice(0, 2).join(" and ")}.`);
  if (skill.countsAsBasic) out.push("Counts as a basic attack.");
  else if (skill.heals) out.push("Heals you.");
  else if (skill.shields) out.push("Shields you.");
  if (!out.length && !skill.damage) out.push("No damage of its own.");
  return out.slice(0, 2).join(" ");
}

export interface GuidePick {
  thing: GuideThing;
  match: GuideMatch;
  why: string;
}

export interface HeroGuide {
  /** The damage items that suit the hero most, best first. */
  damage: GuidePick[];
  /** Defence items with a real tie to the hero's skills (a bigger heal, stacks that build); empty when there is none. */
  defence: GuidePick[];
  /** Why an item is wasted, with the items it is true of. */
  wasted: { reason: string; picks: GuidePick[] }[];
  /** The emblem and one talent of each kind that fit best. */
  runes: GuidePick[];
}

const DAMAGE = 4;
const DEFENCE = 3;
const WASTED_REASONS = 4;
const WASTED_ITEMS = 8;

const fine = (m: GuideMatch) => !m.waste.length && !m.part.length;
/** Boots are never advised (owner 2026-12-25: "boots are situational"). */
const isBoots = (thing: GuideThing) => thing.category === "Boots";

/** Two things that must not be bought together: both cut healing, both ignore armour. */
function clashes(key: string, chosen: readonly string[], pairs: readonly GuidePair[]): boolean {
  return pairs.some((p) => !p.good && ((p.a === key && chosen.includes(p.b)) || (p.b === key && chosen.includes(p.a))));
}

/**
 * A hero's page: what goes with the hero, attack or defence alike, what is wasted and why, and the emblem.
 * A defence item is only listed when it does something for the hero's own skills.
 */
export function heroGuide(hero: GuideHero, things: readonly GuideThing[], pairs: readonly GuidePair[] = []): HeroGuide {
  const all: GuidePick[] = things.map((thing) => {
    const m = match(hero, thing);
    return { thing, match: m, why: why(hero, thing, m) };
  });
  const items = all.filter((p) => p.thing.kind === "ITEM" && !isBoots(p.thing));
  const ranked = items.filter((p) => fine(p.match)).sort((a, b) => b.match.score - a.match.score);
  const damage: GuidePick[] = [];
  for (const p of ranked) {
    if (damage.length >= DAMAGE) break;
    if (p.thing.tags.defence || clashes(p.thing.key, damage.map((d) => d.thing.key), pairs)) continue;
    damage.push(p);
  }
  const defence = ranked.filter((p) => p.thing.tags.defence && p.match.score > 0).slice(0, DEFENCE);

  const groups = new Map<string, GuidePick[]>();
  for (const p of items) {
    if (p.thing.tags.defence) continue;
    const reason = p.match.part[0] ?? p.match.waste[0];
    if (!reason) continue;
    groups.set(reason, [...(groups.get(reason) ?? []), p]);
  }
  // The telling reasons first: made for another way of fighting, then an effect the hero can't use, then the plain wrong stat.
  const rank = (reason: string, picks: GuidePick[]) =>
    (picks[0]?.match.part.length ? 1000 : /fades|needs|big hits/.test(reason) ? 500 : 0) + picks.length;
  const wasted = [...groups.entries()]
    .sort((a, b) => rank(b[0], b[1]) - rank(a[0], a[1]))
    .slice(0, WASTED_REASONS)
    .map(([reason, picks]) => ({
      reason,
      picks: [...picks].sort((a, b) => (b.thing.price ?? 0) - (a.thing.price ?? 0)).slice(0, WASTED_ITEMS),
    }));

  const runes: GuidePick[] = [];
  for (const kind of ["EMBLEM", "TALENT_1", "TALENT_2", "TALENT_3"]) {
    const top = all.filter((p) => p.thing.kind === kind && !p.match.waste.length).sort((a, b) => b.match.score - a.match.score)[0];
    if (top) runes.push(top);
  }
  return { damage, defence, wasted, runes };
}

/** A stat's plain name, what it means, and whether its number is a percentage. */
export const GUIDE_STATS: Record<string, { name: string; means: string; percent?: true }> = {
  mp: { name: "magic power", means: "Skills that grow with it hit harder." },
  ad: { name: "attack", means: "Basic attacks and attack skills hit harder." },
  aa: { name: "adaptive", means: "Becomes attack or magic power, whichever the hero uses." },
  hp: { name: "health", means: "You last longer." },
  pd: { name: "armour", means: "Basic attacks and physical skills hurt less." },
  md: { name: "magic defence", means: "Magic skills hurt less." },
  as: { name: "attack speed", means: "More basic attacks.", percent: true },
  cdr: { name: "cooldown", means: "Skills come back sooner. It stops at 40%.", percent: true },
  ls: { name: "lifesteal", means: "Basic attacks heal you.", percent: true },
  sv: { name: "spell vamp", means: "Skill damage heals you.", percent: true },
  hl: { name: "lifesteal and spell vamp", means: "Basic attacks and skills heal you.", percent: true },
  mpen: { name: "magic piercing", means: "Goes through that much magic defence." },
  crit: { name: "crit chance", means: "That share of basic attacks deals double.", percent: true },
  mana: { name: "mana", means: "More skills before you run dry." },
  mr: { name: "mana regen", means: "Mana comes back faster." },
  rg: { name: "health regen", means: "Health comes back slowly by itself." },
  ms: { name: "speed", means: "You walk faster." },
  msp: { name: "speed", means: "You walk faster.", percent: true },
};

export interface ThingGuide {
  /** "15% attack speed" and what that means. */
  gives: { value: string; means: string }[];
  goesWith: { thing: GuideThing; why: string }[];
  avoid: { thing: GuideThing; why: string }[];
  /** The heroes it powers most; empty when it is the same on everyone or dead in 1v1. */
  heroes: GuideHero[];
  /** A red line under the text: dead in 1v1, or the same on every hero. */
  note: string;
}

const LINKS = 3;
const TOP_HEROES = 8;

export function thingGuide(
  thing: GuideThing,
  things: readonly GuideThing[],
  pairs: readonly GuidePair[],
  heroes: readonly GuideHero[],
): ThingGuide {
  // In our own order (what it adds to damage first, then what keeps you alive), whatever order the API sends.
  const gives = Object.entries(GUIDE_STATS).flatMap(([code, word]) => {
    const value = thing.stats[code];
    return value ? [{ value: `${value.toLocaleString("en-US")}${word.percent ? "%" : ""} ${word.name}`, means: word.means }] : [];
  });
  const byKey = new Map(things.map((t) => [t.key, t]));
  const links = (good: boolean) =>
    pairs
      .filter((p) => p.good === good && (p.a === thing.key || p.b === thing.key))
      .flatMap((p) => {
        const other = byKey.get(p.a === thing.key ? p.b : p.a);
        return other ? [{ thing: other, why: p.why }] : [];
      })
      .slice(0, LINKS);
  const same = !!thing.tags.dead || !!thing.tags.sameForAll;
  const top = same
    ? []
    : heroes
        .map((hero) => ({ hero, score: match(hero, thing).score }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_HEROES)
        .map((x) => x.hero);
  return {
    gives,
    goesWith: links(true),
    avoid: links(false),
    heroes: top,
    note: thing.tags.dead ?? (thing.tags.sameForAll ? "It works the same on every hero." : ""),
  };
}

/** "400 health, 35 attack, 10% cooldown": what a thing gives, in our own order. */
export function statLine(thing: GuideThing, max = Infinity): string {
  return Object.entries(GUIDE_STATS)
    .flatMap(([code, word]) => {
      const value = thing.stats[code];
      return value ? [`${value.toLocaleString("en-US")}${word.percent ? "%" : ""} ${word.name}`] : [];
    })
    .slice(0, max)
    .join(", ");
}

/**
 * Every reason a thing suits a hero, the most telling first, each one sentence built from the hero's own
 * skills (owner 2026-12-25: "why exactly is this item related to this hero ... all of this needs to be
 * dynamic"). Empty when the thing is wasted on the hero.
 */
export function reasons(hero: GuideHero, thing: GuideThing, m: GuideMatch = match(hero, thing)): string[] {
  if (!fine(m)) return [];
  const tags = thing.tags;
  const stat = (k: string) => thing.stats[k] ?? 0;
  const n = hero.name;
  const out: string[] = [];
  const dealt = hero.skills.filter((s) => s.damage !== "" && s.kind !== "Passive");
  const byAttack = hero.skills.filter((s) => s.scales.pa !== undefined || s.scales.xpa !== undefined);
  const byMagic = hero.skills.filter((s) => s.scales.mp !== undefined);
  const byHealth = hero.skills.filter((s) => s.scales.hp !== undefined);
  const timed = hero.skills.filter((s) => s.cooldown > 0 && s.kind !== "Ultimate").sort((a, b) => a.cooldown - b.cooldown);
  const fast = timed[0];
  const slow = timed[timed.length - 1];
  const ult = hero.skills.find((s) => s.kind === "Ultimate" && s.cooldown > 0);
  const counts = hero.skills.find((s) => s.countsAsBasic);
  const magicSkills = dealt.filter((s) => s.damage === "m");
  const ad = stat("ad") + (hero.magic ? 0 : stat("aa"));
  const mp = stat("mp") + (hero.magic ? stat("aa") : 0);
  const grow = (list: GuideSkill[], first: GuideSkill, what: string) =>
    `${list.length >= 2 ? `${list.length} of ${n}’s skills grow` : `${skillName(first)} grows`} with ${what}`;
  const top = (list: GuideSkill[], ratio: (s: GuideSkill) => number) => [...list].sort((a, b) => ratio(b) - ratio(a))[0];

  if (tags.heal) {
    const s = hero.skills.find((k) => k.heals) ?? (tags.healOnly ? undefined : hero.skills.find((k) => k.shields));
    if (s) out.push(`${skillName(s)} ${s.heals ? "heals" : "shields"} ${n}, and this makes it ${tags.heal}% bigger.`);
  }
  if (tags.hit && hero.basic === 2) out.push(`${n} fights with basic attacks, so this goes off all the time.`);
  else if (tags.hit && counts) out.push(`${skillName(counts)} counts as a basic attack, so it sets this off too.`);
  if (tags.weave && hero.basic >= 1 && dealt.length) out.push(`${n} has ${dealt.length} skills to set it off, one basic attack after each.`);
  if (tags.all && fast) out.push(`It builds while ${n} keeps hitting${fast.cooldown <= 9 ? `, and ${skillName(fast)} is back every ${fast.cooldown}s.` : "."}`);
  if (tags.skillHit && fast) out.push(`${skillName(fast)} is back every ${fast.cooldown}s, so this is ready each time.`);
  const firstMagic = magicSkills[0];
  if (tags.magicHit && firstMagic) {
    out.push(`${magicSkills.length >= 2 ? `${magicSkills.length} of ${n}’s skills deal` : `${skillName(firstMagic)} deals`} magic damage, and each hit feeds this.`);
  }
  if (tags.ult && ult) out.push(`${skillName(ult)} has a ${ult.cooldown}s cooldown. ${tags.ult}`);
  const attackRatio = (s: GuideSkill) => Math.max(s.scales.pa ?? 0, s.scales.xpa ?? 0);
  const bestAttack = top(byAttack, attackRatio);
  if (ad && bestAttack) out.push(`${grow(byAttack, bestAttack, "attack")}. ${skillName(bestAttack)} gains ${num(ad * attackRatio(bestAttack))}.`);
  const bestMagic = top(byMagic, (s) => s.scales.mp ?? 0);
  if (mp && bestMagic) out.push(`${grow(byMagic, bestMagic, "magic power")}. ${skillName(bestMagic)} gains ${num(mp * (bestMagic.scales.mp ?? 0))}.`);
  const bestHealth = top(byHealth, (s) => s.scales.hp ?? 0);
  if (stat("hp") && bestHealth) out.push(`${grow(byHealth, bestHealth, "health")}. ${skillName(bestHealth)} gains ${num(stat("hp") * (bestHealth.scales.hp ?? 0))}.`);
  if (stat("cdr") && hero.basic < 2) {
    const longest = ult && (!slow || ult.cooldown > slow.cooldown) ? ult : slow;
    if (longest) out.push(`${n} lives on skills. ${skillName(longest)} comes back ${((longest.cooldown * stat("cdr")) / 100).toFixed(1)}s sooner.`);
  }
  if (hero.basic === 2 && stat("crit")) out.push(`${n} fights with basic attacks. 1 in ${Math.round(100 / stat("crit"))} deals double.`);
  if (hero.basic === 2 && stat("as")) out.push(`${n} fights with basic attacks. This gives ${stat("as")}% more of them.`);
  const steal = stat("ls") + stat("hl");
  if (hero.basic >= 1 && steal) out.push(`Each basic attack heals ${n} for ${steal}% of its damage.`);
  const vamp = stat("sv") + stat("hl");
  if (vamp && dealt.length) out.push(`${n}’s skills heal for ${vamp}% of their damage.`);
  return out;
}

/** The first reason, or the old one-liner when there is none. */
export function because(hero: GuideHero, thing: GuideThing, m: GuideMatch = match(hero, thing)): string {
  return reasons(hero, thing, m)[0] ?? why(hero, thing, m);
}

/** A fact about an enemy that an item can answer. The catalogue's `answers` list says which item answers which. */
export type GuideFact = "MIXED" | "MAGIC_BURST" | "MAGIC" | "BASIC" | "PHYSICAL" | "HEAL" | "BURST" | "PHYSICAL_BURST" | "TANK";

/** One line of the catalogue's answers: this thing answers this fact, and why. `only`: it is bought for nothing else. */
export interface GuideAnswer {
  fact: string;
  thing: string;
  why: string;
  only: boolean;
}

/** What a hero is like to fight, in the terms an item can answer. */
export interface GuideProfile {
  magic: boolean;
  /** Both kinds of damage, neither much more than the other. */
  mixed: boolean;
  /** The first skill that heals the hero, if any. */
  heal: GuideSkill | null;
  /** Lives on basic attacks. */
  basic: boolean;
  /** Tries to kill in one combo. */
  burst: boolean;
  tank: boolean;
}

export function profile(hero: GuideHero): GuideProfile {
  const dealt = hero.skills.filter((s) => s.damage === "m" || s.damage === "p");
  const m = dealt.filter((s) => s.damage === "m").length + (hero.magic ? hero.basic : 0);
  const p = dealt.filter((s) => s.damage === "p").length + (hero.magic ? 0 : hero.basic);
  return {
    magic: m > p || (m === p && hero.magic),
    mixed: m > 0 && p > 0 && Math.min(m, p) / Math.max(m, p) >= 0.6,
    heal: hero.skills.find((s) => s.heals) ?? null,
    basic: hero.basic === 2,
    burst: hero.burst && hero.basic < 2,
    tank: hero.tank,
  };
}

/** A fact about the enemy in one sentence, and the items that answer it. */
export interface GuideFacing {
  fact: GuideFact;
  says: string;
  picks: { thing: GuideThing; why: string; only: boolean }[];
}

/** What to buy when this hero is the enemy (owner 2026-12-25: "she deals magic damage, so magic defence helps"). */
export function facing(enemy: GuideHero, things: readonly GuideThing[], answers: readonly GuideAnswer[]): GuideFacing[] {
  const p = profile(enemy);
  const n = enemy.name;
  const byKey = new Map(things.map((t) => [t.key, t]));
  const out: GuideFacing[] = [];
  const add = (says: string, fact: GuideFact, ...more: GuideFact[]) => {
    const picks: GuideFacing["picks"] = [];
    for (const f of [fact, ...more]) {
      for (const a of answers) {
        const thing = a.fact === f ? byKey.get(a.thing) : undefined;
        if (thing && !isBoots(thing) && !picks.some((x) => x.thing.key === thing.key)) picks.push({ thing, why: a.why, only: a.only });
      }
    }
    if (picks.length) out.push({ fact, says, picks });
  };
  if (p.mixed) add(`${n} deals both magic and physical damage.`, "MIXED");
  else if (p.magic) add(`${n} hits with magic.`, p.burst ? "MAGIC_BURST" : "MAGIC");
  else if (p.basic) add(`${n} fights with basic attacks.`, "BASIC");
  else add(`${n} hits with physical damage.`, "PHYSICAL");
  if (p.heal) add(`${n} heals with ${skillName(p.heal)}.`, "HEAL");
  if (p.burst) add(`${n} wants the kill in one combo.`, "BURST", ...(p.magic ? [] : (["PHYSICAL_BURST"] as const)));
  if (p.tank) add(`${n} has a lot of health.`, "TANK");
  return out;
}

/** A build for one fight: what the hero hits with, what answers the enemy, and what to leave in the shop. */
export interface GuideFight {
  rows: { thing: GuideThing; why: string; forEnemy: boolean }[];
  skip: { reason: string; things: GuideThing[] }[];
}

const FIGHT_DAMAGE = 3;
const FIGHT_DEFENCE = 2;
/** "If you fight with attack. Cuts healing to 60%." is said to a buyer we don't know; here we do. */
const plain = (why: string) => why.replace(/^(If you [^.]*\.|On any hero\.)\s*/, "");

/**
 * Five items for a hero against one enemy (never boots): the hero's own best damage, with an item that
 * answers the enemy's healing or health when one suits the hero, then defence chosen by what the enemy does.
 */
export function versus(
  hero: GuideHero,
  enemy: GuideHero,
  things: readonly GuideThing[],
  pairs: readonly GuidePair[],
  answers: readonly GuideAnswer[],
): GuideFight {
  const p = profile(enemy);
  const groups = facing(enemy, things, answers);
  const matches = new Map<string, GuideMatch>();
  const of = (thing: GuideThing) => {
    const known = matches.get(thing.key);
    if (known) return known;
    const m = match(hero, thing);
    matches.set(thing.key, m);
    return m;
  };
  const chosen: string[] = [];
  const free = (thing: GuideThing) => !chosen.includes(thing.key) && !clashes(thing.key, chosen, pairs);
  const damage: GuideFight["rows"] = [];
  const live: GuideFight["rows"] = [];

  // A damage item that also answers the enemy, when one suits the hero.
  for (const fact of ["HEAL", "TANK"] as const) {
    const best = (groups.find((g) => g.fact === fact)?.picks ?? [])
      .filter((x) => !x.thing.tags.defence && fine(of(x.thing)) && free(x.thing))
      .sort((a, b) => of(b.thing).score - of(a.thing).score)[0];
    if (!best) continue;
    damage.push({ thing: best.thing, why: plain(best.why), forEnemy: true });
    chosen.push(best.thing.key);
  }
  const items = things.filter((t) => t.kind === "ITEM" && !isBoots(t) && fine(of(t))).sort((a, b) => of(b).score - of(a).score);
  for (const thing of items) {
    if (damage.length >= FIGHT_DAMAGE) break;
    if (thing.tags.defence || !free(thing)) continue;
    damage.push({ thing, why: because(hero, thing, of(thing)), forEnemy: false });
    chosen.push(thing.key);
  }

  // Defence by what the enemy does: one answer to each fact first, then second answers.
  for (let round = 0; round < 3 && live.length < FIGHT_DEFENCE; round++) {
    for (const g of groups) {
      if (live.length >= FIGHT_DEFENCE) break;
      const x = g.picks.filter((c) => (c.thing.tags.defence || (g.fact === "BURST" && fine(of(c.thing)))) && free(c.thing))[0];
      if (!x || (round === 0 && live.some((r) => r.thing.key === x.thing.key))) continue;
      live.push({ thing: x.thing, why: plain(x.why), forEnemy: true });
      chosen.push(x.thing.key);
    }
  }
  // Nothing left to answer: defence that goes with the hero's own skills.
  for (const thing of items) {
    if (live.length >= FIGHT_DEFENCE) break;
    if (!thing.tags.defence || of(thing).score <= 0 || !free(thing)) continue;
    live.push({ thing, why: because(hero, thing, of(thing)), forEnemy: false });
    chosen.push(thing.key);
  }

  const byKey = new Map(things.map((t) => [t.key, t]));
  const bought = (...facts: string[]) => {
    const out: GuideThing[] = [];
    for (const a of answers) {
      const thing = a.only && facts.includes(a.fact) ? byKey.get(a.thing) : undefined;
      if (thing && !isBoots(thing) && !out.includes(thing)) out.push(thing);
    }
    return out;
  };
  const skip: GuideFight["skip"] = [];
  const leave = (reason: string, list: GuideThing[]) => {
    if (list.length) skip.push({ reason, things: list });
  };
  const n = enemy.name;
  if (!p.mixed && p.magic) leave(`${n} hits with magic. Armour does nothing.`, bought("PHYSICAL", "BASIC"));
  if (!p.mixed && !p.magic) leave(`${n} hits with physical damage. Magic defence does nothing.`, bought("MAGIC_BURST", "MAGIC"));
  if (!p.magic && !p.basic) leave(`${n} fights with skills, not basic attacks.`, bought("BASIC"));
  if (!p.heal) leave(`${n} doesn’t heal, so there is nothing to cut.`, bought("HEAL"));
  return { rows: [...damage, ...live], skip };
}
