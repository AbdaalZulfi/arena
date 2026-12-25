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
  skills: GuideSkill[];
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

export function readHero(input: { heroId: number; name: string; role: string; skills: readonly GuideSkillSource[] }): GuideHero {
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
  return { heroId: input.heroId, name: input.name, role: input.role, magic, basic, skills };
}

export interface GuideRow {
  /** The skill's slot; null for the hero's basic attacks. */
  slot: number | null;
  name: string;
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

function close(slot: number | null, name: string, reasons: Reason[]): GuideRow {
  const weight = reasons.reduce((sum, r) => sum + r[1], 0);
  const top = [...reasons].sort((a, b) => b[1] - a[1])[0];
  return { slot, name, on: reasons.length > 0, text: top ? top[0] : "", weight };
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
    rows.push(close(s.slot, s.name, r));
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
    rows.push(close(null, "Basic attacks", r));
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
  if (m.lit) return { title: `POWERS ${m.lit} OF ${m.of}`, reason: label(thing), bad: false };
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
    (m.best ? `${m.best.name}: ${m.best.text}` : thing.tags.defence ? `It keeps ${hero.name} alive.` : thing.text)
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
  /** The items that power the hero most. */
  fits: GuidePick[];
  /** Why an item is wasted, with the items it is true of. */
  wasted: { reason: string; picks: GuidePick[] }[];
  /** The emblem and one talent of each kind that fit best. */
  runes: GuidePick[];
}

const FITS = 5;
const WASTED_REASONS = 3;
const WASTED_ITEMS = 6;

export function heroGuide(hero: GuideHero, things: readonly GuideThing[]): HeroGuide {
  const all: GuidePick[] = things.map((thing) => {
    const m = match(hero, thing);
    return { thing, match: m, why: why(hero, thing, m) };
  });
  const builds = all.filter((p) => p.thing.kind === "ITEM" && !p.thing.tags.defence);
  const fits = builds
    .filter((p) => !p.match.waste.length && !p.match.part.length)
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, FITS);

  const groups = new Map<string, GuidePick[]>();
  for (const p of builds) {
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
  return { fits, wasted, runes };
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
  hl: { name: "lifesteal, both kinds", means: "Basic attacks and skills heal you.", percent: true },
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
