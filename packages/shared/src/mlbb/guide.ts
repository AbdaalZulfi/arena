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
  /** The game's own words for it, as the weekly sync stored them: its stat lines and what it does. Missing until fetched. */
  game?: { stats: string[]; text: string } | null;
  /** Stats where the game's published text says this number, and ours was checked in the game's shop and kept. */
  settled?: Record<string, number>;
}

/** A battle spell as the game words it. */
export interface GuideSpell {
  name: string;
  text: string;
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
  /** The skill gives the hero lifesteal or spell vamp worth cutting ("gains 5% - 20% Hybrid Lifesteal"). */
  steals: boolean;
  shields: boolean;
  /** Speaks of "the next Basic Attack": one enhanced hit, not a stream of them. */
  nextHit: boolean;
  /** Speaks of Attack Speed. */
  swift: boolean;
  /** Speaks of crit chance or crit damage, or says it can crit. */
  crits: boolean;
  /** Its damage takes a share of the target's max health, so health alone doesn't blunt it. */
  takesMaxHp: boolean;
  /** "HP obtained from equipment is increased by 30%": this many percent more health from items; 0 when none. */
  hpBonus: number;
  /** "converts each point of Extra Physical Defense and Extra Magic Defense into 3.5 Magic Power"; null when none. */
  defPower: { per: number; stat: string } | null;
  /** The first kind of damage its text names. */
  damage: GuideDamage;
  /** Every kind it deals: one skill can deal physical and magic at once (owner's Esmeralda, 2027-01-02). */
  deals: Exclude<GuideDamage, "">[];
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
  /**
   * Basic attacks come one at a time, each made bigger by a skill, and nothing in the kit speaks of attack speed
   * (owner's Clint and Lesley, 2026-12-27): attack, crit and after-a-skill effects fit, a stream of fast hits doesn't.
   */
  heavy: boolean;
  /** Some skill speaks of crit, so crit chance is worth more here. */
  crits: boolean;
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

const seconds = (cooldown: string) => {
  const cd = Number(/CD:\s*([\d.]+)/.exec(cooldown)?.[1] ?? 0);
  return Number.isFinite(cd) ? cd : 0;
};

/** A cooldown this long belongs to an ultimate. */
const ULT_CD = 30;

/**
 * Which button each skill sits on. Four skills are the passive, two skills and the ultimate; five have a third
 * skill. A hero with forms lists the base set first and each form's skills after it, so the last one is not the
 * ultimate: that is the first long cooldown, and a form's skills start again at Skill 1 (owner 2026-12-27:
 * the skill that lifts Edith out of Phylax is her ult, and the page called it Skill 3).
 */
export function skillLabels(skills: readonly { name: string; cooldown: string }[]): string[] {
  const n = skills.length;
  const cd = skills.map((s) => seconds(s.cooldown));
  const plain = skills.map((_, i) => (i === 0 ? "Passive" : i === n - 1 ? "Ultimate" : `Skill ${i}`));
  if (n <= 4) return plain;
  const long = cd.findIndex((c, i) => i >= 3 && c >= ULT_CD);
  if (n === 5) {
    // The ultimate comes fourth and a third skill after it, or the other way round.
    return long === 3 ? ["Passive", "Skill 1", "Skill 2", "Ultimate", "Skill 3"] : plain;
  }
  // Three skills on one cooldown and no long one: there is no ultimate, and the forms repeat the three.
  const none = long < 0 && (cd[1] ?? 0) > 0 && cd[1] === cd[2] && cd[2] === cd[3];
  const ult = none ? -1 : long < 0 ? 3 : long;
  const buttons = none ? 3 : ult;
  const out: string[] = [];
  skills.forEach((s, i) => {
    const same = skills.findIndex((o) => o.name === s.name);
    if (same < i) out.push(out[same] ?? "Skill 1");
    else if (i === 0) out.push("Passive");
    else if (i === ult || (ult > 0 && i > ult && (cd[i] ?? 0) >= ULT_CD)) out.push("Ultimate");
    else if (ult < 0 || i < ult) out.push(`Skill ${ult < 0 ? ((i - 1) % buttons) + 1 : i}`);
    else {
      const k = (i - ult - 1) % buttons;
      out.push(k < buttons - 1 ? `Skill ${k + 1}` : "Ultimate");
    }
  });
  return out;
}

/** "gains 5% - 20% Hybrid Lifesteal", "Spell Vamp by 1.25% per stack": a real amount, or one that stacks. Not "benefits from 50% Spell Vamp". */
function givesLifesteal(text: string): boolean {
  for (const sentence of text.split(/\.\s+(?=[A-Z])/)) {
    const grows = /stack|up to/i.test(sentence);
    for (const m of sentence.matchAll(/(from\s+)?(\d+(?:\.\d+)?)%\s*(?:extra\s+)?(?:Hybrid\s+)?(?:Lifesteal|Spell Vamp)\b(?!\s*Ratio)/gi)) {
      if (!m[1] && (Number(m[2]) >= 10 || grows)) return true;
    }
    for (const m of sentence.matchAll(/(?:Lifesteal|Spell Vamp)\s+by\s+(\d+(?:\.\d+)?)%/gi)) {
      if (Number(m[1]) >= 10 || grows) return true;
    }
  }
  return false;
}

/** One skill's traits from the game's text. `label` is its button when the hero has forms (see skillLabels). */
export function readSkill(source: GuideSkillSource, index: number, count: number, label?: string): GuideSkill {
  const text = source.description.replace(/\s+/g, " ").trim();
  const cd = seconds(source.cooldown);
  const deals = [...new Set([...text.matchAll(/(Magic|Physical|True) Damage/g)].map((m) => (m[1] === "Magic" ? "m" : m[1] === "Physical" ? "p" : "t") as Exclude<GuideDamage, "">))];
  const button = label ?? (index === 0 ? "Passive" : index === count - 1 ? "Ultimate" : `Skill ${index}`);
  const turns = /converts? each point of (?:Extra )?(?:Physical|Magic) Defense[^.]*? into ([\d.]+) (Magic Power|Physical Attack)/i.exec(text);
  return {
    slot: source.slot,
    name: source.name,
    kind: button === "Passive" ? "Passive" : button === "Ultimate" ? "Ultimate" : "Skill",
    label: button,
    cooldown: cd,
    scales: readScales(text),
    countsAsBasic: /attack effects?|Basic Attack Damage|(counts?|considered|treated) as (a )?Basic Attack/i.test(text),
    mentionsBasic: /Basic Attack/i.test(text),
    // "gradually converts her shield into HP" is a heal too.
    heals: /(recover|restor|regenerat|heal)[^!?;]{0,60}\bHP\b/i.test(text) || /\bconvert[^.!?;]*\binto (?:his |her |its |their )?HP\b/i.test(text),
    steals: givesLifesteal(text),
    shields: /\bshield\b/i.test(text),
    nextHit: /next (?:\d+ )?(?:enhanced )?Basic Attack/i.test(text),
    swift: /Attack Speed/i.test(text),
    crits: /crit chance|crit damage|can crit/i.test(text),
    takesMaxHp: deals.length > 0 && /(?:target|enem(?:y|ies))['’]?s?['’]? Max HP/i.test(text),
    hpBonus: Number(/HP (?:obtained|gained) from (?:equipment|items)[^.]*?increased by (\d+)%/i.exec(text)?.[1] ?? 0),
    defPower: turns ? { per: Number(turns[1]), stat: /Magic/i.test(turns[2] ?? "") ? "magic power" : "attack" } : null,
    damage: deals[0] ?? "",
    deals,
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
  const buttons = skillLabels(sorted);
  const all = sorted.map((s, i) => readSkill(s, i, sorted.length, buttons[i]));
  const skills =
    all.length <= MAX_SKILLS
      ? all
      : all.filter((s) => s.cooldown > 0 || Object.keys(s.scales).length > 0 || s.countsAsBasic).slice(0, MAX_SKILLS);
  const grows = (k: keyof GuideSkill["scales"]) => all.filter((s) => s.scales[k] !== undefined).length;
  const physical = grows("pa") + grows("xpa");
  const magic =
    grows("mp") > physical ||
    (physical === 0 && all.filter((s) => s.deals.includes("m")).length > all.filter((s) => s.deals.includes("p")).length);
  const mentions = all.filter((s) => s.mentionsBasic).length;
  const basic: 0 | 1 | 2 =
    // A marksman lives on basic attacks, unless no skill of theirs speaks of one: that one shoots with skills (owner's Granger, 2026-12-27).
    (/Marksman/i.test(input.role) && mentions >= 1) || mentions >= 3 ? 2 : mentions >= 2 || (mentions >= 1 && /Fighter|Assassin/i.test(input.role)) ? 1 : 0;
  const specialities = [...(input.specialities ?? [])];
  return {
    heroId: input.heroId,
    name: input.name,
    role: input.role,
    magic,
    basic,
    specialities,
    heavy: all.some((s) => s.nextHit) && !all.some((s) => s.swift),
    crits: all.some((s) => s.crits),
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
  const magicSkills = hero.skills.filter((s) => s.deals.includes("m") && s.kind !== "Passive");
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
    if (tags.magicHit && s.deals.includes("m") && s.kind !== "Passive" && (!tags.fade || (s.cooldown > 0 && s.cooldown <= tags.fade + 1))) {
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
    if (s.hpBonus && stat("hp")) {
      r.push([`Its ${num(stat("hp"))} health counts as ${num(stat("hp") * (1 + s.hpBonus / 100))}.`, Math.min(4, (stat("hp") * s.hpBonus) / 100 / 100)]);
    }
    const armour = stat("pd") + stat("md");
    if (s.defPower && armour) {
      r.push([`Its ${armour} defence becomes ${num(armour * s.defPower.per)} ${s.defPower.stat}.`, Math.min(2.5, (armour * s.defPower.per) / 100)]);
    }
    if (tags.all && s.damage) r.push([tags.all, 0.5]);
    if (vamp && s.damage) r.push([`Heals you for ${vamp}% of its damage.`, vamp * 0.04]);
    rows.push(close(s.slot, s.name, s.label, r));
  }

  {
    const w = BASIC_WEIGHT[hero.basic];
    const r: Reason[] = [];
    // One big hit after each skill: what makes that hit bigger counts for more, what needs many hits for less.
    const many = hero.heavy ? 0.25 : 1;
    const big = hero.heavy ? 1.6 : 1;
    if (usesBasic && tags.hit) r.push([tags.hit, 2 * w * many]);
    if (tags.weave) r.push([tags.weave, 1.2 * w * big]);
    if (usesBasic && tags.open) r.push([tags.open, 0.8 * w * big]);
    if (ad) r.push([`${num(ad)} attack on every hit.`, (ad / 60) * w * big]);
    if (usesBasic && stat("as")) r.push([`${stat("as")}% more hits.`, (stat("as") / 15) * w * many]);
    if (usesBasic && stat("crit")) r.push([`1 hit in ${Math.round(100 / stat("crit"))} deals double.`, (stat("crit") / 15) * w * (hero.crits ? 1.6 : 1)]);
    if (usesBasic && steal) r.push([`Each hit heals ${steal}% of its damage.`, (steal / 10) * w]);
    rows.push(close(null, "Basic attacks", null, r));
  }

  const waste: string[] = [];
  const part: string[] = [];
  const grows = (k: keyof GuideSkill["scales"]) => hero.skills.some((s) => s.scales[k] !== undefined);
  const deals = (kind: "m" | "p") => hero.skills.some((s) => s.deals.includes(kind));
  if (stat("mp") > 0 && !grows("mp")) waste.push(`No ${hero.name} skill uses magic power.`);
  // One odd ratio doesn't make a magic item fit an attack hero, nor the other way round.
  else if (stat("mp") > 0 && !hero.magic && (grows("pa") || grows("xpa")) && !deals("m")) waste.push(`${hero.name} fights with attack, not magic power.`);
  if (stat("ad") > 0 && !grows("pa") && !grows("xpa") && hero.basic < 2) waste.push(`No ${hero.name} skill uses attack.`);
  else if (stat("ad") > 0 && hero.magic && hero.basic < 2 && !deals("p")) waste.push(`${hero.name} fights with magic power, not attack.`);
  if (tags.magicHit && magicSkills.length === 0) waste.push(`It needs magic damage. ${hero.name} has none.`);
  else if (tags.fade && !magicSkills.some((s) => s.cooldown > 0 && s.cooldown <= (tags.fade ?? 0) + 1)) {
    waste.push(`Its effect fades in ${tags.fade} seconds. ${hero.name} hits too slowly.`);
  }
  if (tags.needsHeal && !hero.skills.some((s) => s.heals || s.shields)) waste.push("It needs a heal or shield skill.");
  if (tags.burst && damaging.filter((s) => s.cooldown > 0 && s.cooldown <= 5).length < 2 && !anyCounts) waste.push(tags.burst);
  if (tags.dead) waste.push(tags.dead);
  const forHits = stat("as") + stat("crit") * 1.5 + stat("ls") * 1.5 + (tags.hit ? 30 : 0);
  // Said outright only of a hero who lives on basic attacks; for the rest such items just rank lower.
  if (hero.heavy && hero.basic === 2 && tags.hit && stat("as") && !stat("crit") && waste.length === 0) {
    part.push(`Made for a stream of fast hits. ${hero.name} lands one big hit after each skill.`);
  }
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
  /** A tank: health and defence come first, and there is more of it (owner's Belerick, 2026-12-27). */
  defenceFirst: boolean;
}

const DAMAGE = 4;
const DEFENCE = 3;
/** A tank's seven the other way round. */
const TANK_DAMAGE = 2;
const TANK_DEFENCE = 5;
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
  const most = hero.tank ? { damage: TANK_DAMAGE, defence: TANK_DEFENCE } : { damage: DAMAGE, defence: DEFENCE };
  for (const p of ranked) {
    if (damage.length >= most.damage) break;
    if (p.thing.tags.defence || clashes(p.thing.key, damage.map((d) => d.thing.key), pairs)) continue;
    damage.push(p);
  }
  const defence = ranked.filter((p) => p.thing.tags.defence && p.match.score > 0).slice(0, most.defence);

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
  return { damage, defence, wasted, runes, defenceFirst: hero.tank };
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
  mpp: { name: "magic piercing", means: "Goes through that share of magic defence.", percent: true },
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
  const magicSkills = dealt.filter((s) => s.deals.includes("m"));
  const ad = stat("ad") + (hero.magic ? 0 : stat("aa"));
  const mp = stat("mp") + (hero.magic ? stat("aa") : 0);
  const grow = (list: GuideSkill[], first: GuideSkill, what: string) =>
    `${list.length >= 2 ? `${list.length} of ${n}’s skills grow` : `${skillName(first)} grows`} with ${what}`;
  const top = (list: GuideSkill[], ratio: (s: GuideSkill) => number) => [...list].sort((a, b) => ratio(b) - ratio(a))[0];

  if (tags.heal) {
    const s = hero.skills.find((k) => k.heals) ?? (tags.healOnly ? undefined : hero.skills.find((k) => k.shields));
    if (s) out.push(`${skillName(s)} ${s.heals ? "heals" : "shields"} ${n}, and this makes it ${tags.heal}% bigger.`);
  }
  const armour = stat("pd") + stat("md");
  const turns = hero.skills.find((k) => k.defPower);
  if (turns?.defPower && armour) {
    out.push(`${skillName(turns)} turns defence into ${turns.defPower.stat}. This item’s ${armour} becomes ${num(armour * turns.defPower.per)}.`);
  }
  const bigger = hero.skills.find((k) => k.hpBonus > 0);
  if (bigger && stat("hp")) {
    out.push(`${skillName(bigger)} makes health from items ${bigger.hpBonus}% bigger. This item’s ${num(stat("hp"))} counts as ${num(stat("hp") * (1 + bigger.hpBonus / 100))}.`);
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
  const critSkill = hero.skills.find((k) => k.crits && k.nextHit) ?? hero.skills.find((k) => k.crits);
  if (stat("crit") && hero.basic >= 1 && critSkill) out.push(`${skillName(critSkill)} can crit. This adds ${stat("crit")}% to the chance.`);
  else if (hero.basic === 2 && stat("crit")) out.push(`${n} fights with basic attacks. 1 in ${Math.round(100 / stat("crit"))} deals double.`);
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
  /** The first skill that heals the hero, or failing that gives lifesteal or spell vamp, if any. */
  heal: GuideSkill | null;
  /** A skill that gives the hero a shield, if any: what cuts healing cuts it too. */
  shield: GuideSkill | null;
  /** "The damage dealt by Esmeralda ignores all shield effects": a shield of yours is no help. */
  ignoresShields: boolean;
  /** Its basic attacks do nothing special; false when the passive makes every one of them hit harder. */
  plainHits: boolean;
  /** Has a skill that deals magic damage, and one that deals physical: the other defence still does something. */
  hitsMagic: boolean;
  hitsPhysical: boolean;
  /** A skill whose damage takes a share of your max health, if any. */
  maxHp: GuideSkill | null;
  /** Lives on basic attacks. */
  basic: boolean;
  /** Tries to kill in one combo. */
  burst: boolean;
  tank: boolean;
}

export function profile(hero: GuideHero): GuideProfile {
  // A skill that deals both kinds counts for both.
  const m = hero.skills.filter((s) => s.deals.includes("m")).length + (hero.magic ? hero.basic : 0);
  const p = hero.skills.filter((s) => s.deals.includes("p")).length + (hero.magic ? 0 : hero.basic);
  // Moonton calls the hero Regen and no skill says it outright: Ruby lives on the spell vamp her passive lets her use.
  const regen = hero.specialities.some((s) => /^regen$/i.test(s.trim()));
  return {
    magic: m > p || (m === p && hero.magic),
    mixed: m > 0 && p > 0 && Math.min(m, p) / Math.max(m, p) >= 0.6,
    heal: hero.skills.find((s) => s.heals) ?? hero.skills.find((s) => s.steals) ?? (regen ? hero.skills.find((s) => /Lifesteal|Spell Vamp/i.test(s.description)) : null) ?? null,
    shield: hero.skills.find((s) => /\b(?:gain|get|grant|receiv)[^.!?;]*(?:\([^)]*\)[^.!?;()]*)*\bshield\b/i.test(s.description)) ?? null,
    ignoresShields: hero.skills.some((s) => /\bignor\w+ (?:all |any )?(?:enemy |enemies['’] )?shields?\b/i.test(s.description)),
    plainHits: !hero.skills.some((s) => s.kind === "Passive" && /(?:\beach|['’]s|['’]|\bhis|\bher|\bits) Basic Attacks? (?:also |will )?deals? /i.test(s.description)),
    hitsMagic: hero.skills.some((s) => s.deals.includes("m")),
    hitsPhysical: hero.skills.some((s) => s.deals.includes("p")),
    maxHp: hero.skills.find((s) => s.takesMaxHp) ?? null,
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
  // Both defences in one item first, then those for the side the hero leans to, then the other side.
  if (p.mixed) add(`${n} deals both magic and physical damage.`, "MIXED", ...(p.magic ? (["MAGIC", "PHYSICAL"] as const) : (["PHYSICAL", "MAGIC"] as const)));
  else if (p.magic) add(`${n} hits with magic.`, p.burst ? "MAGIC_BURST" : "MAGIC");
  else if (p.basic) add(`${n} fights with basic attacks.`, "BASIC");
  else add(`${n} hits with physical damage.`, "PHYSICAL");
  if (p.heal) add(p.heal.heals ? `${n} heals with ${skillName(p.heal)}.` : `${n} gets lifesteal from ${skillName(p.heal)}.`, "HEAL");
  if (p.burst) add(`${n} wants the kill in one combo.`, "BURST", ...(p.magic ? [] : (["PHYSICAL_BURST"] as const)));
  if (p.tank) add(`${n} has a lot of health.`, "TANK");
  return out;
}

/** A build for one fight: what the hero hits with, what answers the enemy, and what to leave in the shop. */
export interface GuideFight {
  rows: { thing: GuideThing; why: string; forEnemy: boolean }[];
  skip: { reason: string; things: GuideThing[] }[];
}

const FIGHT_ITEMS = 5;
/** How many of the five are the hero's own damage; a tank turns it round. */
const FIGHT_DAMAGE = 3;
const FIGHT_DAMAGE_TANK = 2;
/** This much health on a defence item and it is bought for the health. */
const BIG_HEALTH = 1000;
/** Which damage a defence item is against: armour, magic defence, or both. */
const side = (thing: GuideThing) => (thing.stats.pd && thing.stats.md ? "both" : thing.stats.pd ? "p" : "m");
/** Magic damage that ticks ("every 0.25s") or is back within 5 seconds: what a magic hit sets off for 3 seconds hardly stops. */
const keepsBurning = (hero: GuideHero) =>
  hero.magic && hero.skills.some((s) => s.deals.includes("m") && s.kind !== "Passive" && (/Magic Damage every (?:0?\.\d+|1)s/i.test(s.description) || (s.cooldown > 0 && s.cooldown <= 5)));
/** Bought for the shield it gives you: our own line on it starts with that. */
const shieldItem = (thing: GuideThing) => /^A shield\b/.test(thing.text);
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
  const nDamage = hero.tank ? FIGHT_DAMAGE_TANK : FIGHT_DAMAGE;
  const nDefence = FIGHT_ITEMS - nDamage;
  const forHealth = (thing: GuideThing) => !!thing.tags.defence && (thing.stats.hp ?? 0) >= BIG_HEALTH;
  const chosen: string[] = [];
  const free = (thing: GuideThing) => !chosen.includes(thing.key) && !clashes(thing.key, chosen, pairs);
  const damage: GuideFight["rows"] = [];
  const live: GuideFight["rows"] = [];

  // One defence item that answers two things at once comes first for a tank, who stands next to the enemy: against
  // mixed damage and healing, Dominance Ice does both, and a second item that cuts healing adds nothing. Not for one
  // whose magic keeps landing (owner's Gloo, 2027-01-02): Glowing Wand keeps the cut on and adds damage.
  if (hero.tank && p.mixed && !keepsBurning(hero)) {
    const healing = groups.find((g) => g.fact === "HEAL")?.picks ?? [];
    const both = (groups.find((g) => g.fact === "MIXED")?.picks ?? []).find((x) => x.thing.tags.defence && healing.some((h) => h.thing.key === x.thing.key));
    if (both) {
      const cut = healing.find((h) => h.thing.key === both.thing.key)?.why ?? "";
      live.push({ thing: both.thing, why: `${both.why} ${plain(cut)}`.trim(), forEnemy: true });
      chosen.push(both.thing.key);
    }
  }

  // A damage item that also answers the enemy, when one suits the hero.
  for (const fact of ["HEAL", "TANK"] as const) {
    if (damage.length >= nDamage) break;
    const best = (groups.find((g) => g.fact === fact)?.picks ?? [])
      .filter((x) => !x.thing.tags.defence && fine(of(x.thing)) && free(x.thing))
      .sort((a, b) => of(b.thing).score - of(a.thing).score)[0];
    if (!best) continue;
    damage.push({ thing: best.thing, why: plain(best.why), forEnemy: true });
    chosen.push(best.thing.key);
  }
  const items = things.filter((t) => t.kind === "ITEM" && !isBoots(t) && fine(of(t)) && !(p.ignoresShields && shieldItem(t))).sort((a, b) => of(b).score - of(a).score);
  for (const thing of items) {
    if (damage.length >= nDamage) break;
    if (thing.tags.defence || !free(thing)) continue;
    damage.push({ thing, why: because(hero, thing, of(thing)), forEnemy: false });
    chosen.push(thing.key);
  }

  // Defence by what the enemy does: one answer to each fact first, then second answers.
  for (let round = 0; round < 3 && live.length < nDefence; round++) {
    for (const g of groups) {
      if (live.length >= nDefence) break;
      // Against both kinds: the item with both defences and one for the heavier side, or one for each side. Never two
      // for the same side; the rest is the hero's own.
      const have = g.fact === "MIXED" ? live.filter((r) => g.picks.some((c) => c.thing.key === r.thing.key)).map((r) => side(r.thing)) : [];
      if (have.length >= 2) continue;
      const x = g.picks.filter((c) => !have.includes(side(c.thing)) && (c.thing.tags.defence || (g.fact === "BURST" && fine(of(c.thing)))) && free(c.thing))[0];
      if (!x || (round === 0 && live.some((r) => r.thing.key === x.thing.key))) continue;
      live.push({ thing: x.thing, why: plain(x.why), forEnemy: true });
      chosen.push(x.thing.key);
    }
  }
  // Nothing left to answer: defence that goes with the hero's own skills.
  for (const thing of items) {
    if (live.length >= nDefence) break;
    if (!thing.tags.defence || of(thing).score <= 0 || !free(thing) || (p.maxHp && forHealth(thing))) continue;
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
    // Never an item the build above just told them to buy.
    const things = list.filter((t) => !chosen.includes(t.key));
    if (things.length) skip.push({ reason, things });
  };
  const n = enemy.name;
  if (!p.mixed && p.magic && !p.hitsPhysical) leave(`${n} hits with magic. Armour does nothing.`, bought("PHYSICAL", "BASIC"));
  if (!p.mixed && !p.magic && !p.hitsMagic) leave(`${n} hits with physical damage. Magic defence does nothing.`, bought("MAGIC_BURST", "MAGIC"));
  if (!p.magic && !p.basic && p.plainHits) leave(`${n} fights with skills, not basic attacks.`, bought("BASIC"));
  // What cuts healing cuts shields as well, so a hero with a shield still gives it something to do.
  if (!p.heal && !p.shield) leave(`${n} doesn’t heal, so there is nothing to cut.`, bought("HEAL"));
  if (p.ignoresShields) leave(`${n}’s damage goes through shields. A shield won’t save you.`, things.filter((t) => t.kind === "ITEM" && shieldItem(t)));
  if (p.maxHp) {
    leave(
      `${n}’s ${skillName(p.maxHp)} takes a share of your max health. More health feeds it.`,
      things.filter((t) => t.kind === "ITEM" && forHealth(t)),
    );
  }
  return { rows: [...damage, ...live], skip };
}

/** A game stat line as one of our codes and its number: "+80 Extra Physical Attack" is ["ad", 80]. Null for a stat we keep no number for. */
export function readStatLine(line: string): [key: string, value: number] | null {
  const m = /\+?\s*([\d.]+)\s*(%?)\s*(.*)/.exec(line);
  if (!m) return null;
  const value = Number(m[1]);
  const of = m[3] ?? "";
  if (!Number.isFinite(value)) return null;
  const key = /Hybrid Lifesteal/i.test(of)
    ? "hl"
    : /Spell Vamp/i.test(of)
      ? "sv"
      : /Lifesteal/i.test(of)
        ? "ls"
        : /Physical Attack/i.test(of)
          ? "ad"
          : /Adaptive Attack/i.test(of)
            ? "aa"
            : /Magic Power/i.test(of)
              ? "mp"
              : /Physical Defense/i.test(of)
                ? "pd"
                : /Magic Defense/i.test(of)
                  ? "md"
                  : /Attack Speed/i.test(of)
                    ? "as"
                    : /Cooldown Reduction/i.test(of)
                      ? "cdr"
                      : /Crit Chance/i.test(of)
                        ? "crit"
                        : /Mana Regen/i.test(of)
                          ? "mr"
                          : /HP Regen/i.test(of)
                            ? "rg"
                            : /\bMana\b/i.test(of)
                              ? "mana"
                              : /\bHP\b/i.test(of)
                                ? "hp"
                                : /Movement Speed/i.test(of)
                                  ? m[2] === "%"
                                    ? "msp"
                                    : "ms"
                                  : /Magic Penetration/i.test(of)
                                    ? m[2] === "%"
                                      ? "mpp"
                                      : "mpen"
                                    : null;
  return key ? [key, value] : null;
}

/** One number of ours that the game states differently. ours or game is null when that side has no such number. */
export interface GuideDifference {
  thing: GuideThing;
  /** The stat's plain name: "attack", "lifesteal". */
  stat: string;
  ours: number | null;
  game: number | null;
}

/**
 * Where our hand-kept numbers and the game's own stat lines disagree (owner 2026-12-27: our list said
 * Concentrated Energy had no lifesteal). Only things the game's words have arrived for, and only stats we
 * keep a number for. The game's text can itself lag a patch, so this is a list to check in the shop, not a verdict.
 */
export function guideDifferences(things: readonly GuideThing[]): GuideDifference[] {
  const out: GuideDifference[] = [];
  for (const thing of things) {
    const lines = thing.game?.stats ?? [];
    if (lines.length === 0) continue;
    const game: Record<string, number> = {};
    for (const line of lines) {
      const read = readStatLine(line);
      if (read) game[read[0]] = read[1];
    }
    for (const key of new Set([...Object.keys(thing.stats), ...Object.keys(game)])) {
      const ours = thing.stats[key] ?? null;
      const theirs = game[key] ?? null;
      // Checked in the game's shop already: the published text is the one that is behind.
      if (theirs !== null && thing.settled?.[key] === theirs) continue;
      if (ours !== theirs) out.push({ thing, stat: GUIDE_STATS[key]?.name ?? key, ours, game: theirs });
    }
  }
  return out;
}

/** How a hero has done in the league's own 1v1 matches. */
export interface HeroRecord {
  games: number;
  wins: number;
}

/** Every hero's record from the league's matches (all seasons). The winner is the stored one, never worked out from kills. */
export function heroRecords(
  matches: readonly { player1Id: number; player2Id: number; character1Id?: number | null; character2Id?: number | null; winnerId?: number | null }[],
): Map<number, HeroRecord> {
  const out = new Map<number, HeroRecord>();
  const add = (heroId: number, won: boolean) => {
    const r = out.get(heroId) ?? { games: 0, wins: 0 };
    out.set(heroId, { games: r.games + 1, wins: r.wins + (won ? 1 : 0) });
  };
  for (const m of matches) {
    if (m.winnerId == null) continue;
    // An old match saved without its heroes says nothing about either.
    if (m.character1Id != null) add(m.character1Id, m.winnerId === m.player1Id);
    if (m.character2Id != null) add(m.character2Id, m.winnerId === m.player2Id);
  }
  return out;
}

/** One hero of a hand with the number it is ranked by. league: from our own 1v1s; otherwise the game's ranked rate stands in. */
export interface HandRate {
  heroId: number;
  /** A fraction; null when nothing is known about the hero. */
  rate: number | null;
  league: boolean;
  /** League matches behind the number; 0 when it is the stand-in. */
  games: number;
}

/**
 * A hand, best first (owner 2026-12-28: "the win rate is backed by all the matches that have been played by
 * that hero in our 1 vs 1. If not there then you can do logic"). A hero the league has played is ranked by its
 * record here; one it hasn't, by the game's ranked win rate. Ties: our own number before a stand-in, then the
 * one with more matches behind it, then the hand's own order. A hero with no number at all comes last.
 */
export function rankHand(heroIds: readonly number[], records: ReadonlyMap<number, HeroRecord>, ranked: (heroId: number) => number | null): HandRate[] {
  const rows = heroIds.map((heroId, at) => {
    const r = records.get(heroId);
    const league = !!r && r.games > 0;
    return { heroId, rate: league ? r.wins / r.games : ranked(heroId), league, games: league ? r.games : 0, at };
  });
  rows.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || Number(b.league) - Number(a.league) || b.games - a.games || a.at - b.at);
  return rows.map(({ at: _at, ...row }) => row);
}
