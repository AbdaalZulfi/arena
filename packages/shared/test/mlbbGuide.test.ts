import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  heroGuide,
  match,
  readHero,
  readSkill,
  skillLine,
  thingGuide,
  verdict,
  why,
  type GuidePair,
  type GuideThing,
} from "../src";

// Our own catalogue, as the API serves it; the heroes below are made up, written the way the game writes skills.
const catalogue = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../api/src/main/resources/mlbb/guide.json", import.meta.url)), "utf8"),
) as { things: GuideThing[]; pairs: GuidePair[] };
const thing = (key: string): GuideThing => {
  const found = catalogue.things.find((t) => t.key === key);
  if (!found) throw new Error(`No ${key} in the catalogue`);
  return found;
};

const skill = (slot: number, name: string, cooldown: string, description: string) => ({ slot, name, cooldown, description });

/** Fights with skills: nothing mentions basic attacks. */
const lancer = readHero({
  heroId: 1,
  name: "Lancer",
  role: "Fighter",
  skills: [
    skill(0, "Watchful Eye", "", "Marks a nearby enemy hero every 7s."),
    skill(1, "Sweep", "CD: 8", "Deals 200 (+0.6 Total Physical Attack) Physical Damage and stuns targets."),
    skill(2, "Lunge", "CD: 10   Mana Cost: 60", "Charges, dealing 135 (+0.6 Total Physical Attack) Physical Damage and recovering 70 (+0.6 Total Physical Attack) HP."),
    skill(3, "Cleave", "CD: 24", "Deals 325 (+1 Total Physical Attack) Physical Damage (+8% of the target's Max HP)."),
  ],
});

/** Lives on basic attacks; her ultimate carries attack effects. */
const gunner = readHero({
  heroId: 2,
  name: "Gunner",
  role: "Marksman",
  skills: [
    skill(0, "Steady Aim", "", "Each Basic Attack grants 5% Attack Speed."),
    skill(1, "Scatter", "CD: 6", "Deals 150 (+0.8 Total Physical Attack) Physical Damage."),
    skill(2, "Barrage", "CD: 35", "Fires 6 shots, each dealing 80 (+0.5 Total Physical Attack) Physical Damage. Each shot can trigger attack effects."),
  ],
});

/** A slow mage with a shield. */
const sage = readHero({
  heroId: 3,
  name: "Sage",
  role: "Mage",
  skills: [
    skill(0, "Insight", "", "Gains Magic Power over time."),
    skill(1, "Bolt", "CD: 5", "Deals 300 (+120% Total Magic Power) Magic Damage."),
    skill(2, "Ward", "CD: 12", "Gains a 400 (+1.5 Total Magic Power) shield."),
    skill(3, "Storm", "CD: 40", "Deals 600 (+1.8 Total Magic Power) Magic Damage."),
  ],
});

describe("reading a skill", () => {
  it("finds what it grows with, as a ratio", () => {
    expect(lancer.skills[1]?.scales).toEqual({ pa: 0.6 });
    expect(sage.skills[1]?.scales).toEqual({ mp: 1.2 });
    // The target's health is about them, not about what you build.
    expect(lancer.skills[3]?.scales).toEqual({ pa: 1 });
    expect(readSkill(skill(1, "Bulk", "CD: 9", "Deals 100 (+6% Max HP) Physical Damage."), 1, 3).scales).toEqual({ hp: 0.06 });
    expect(readSkill(skill(1, "Edge", "CD: 9", "Deals 100 (+50% Extra Physical Attack) Physical Damage."), 1, 3).scales).toEqual({ xpa: 0.5 });
  });

  it("reads the cooldown, the kind and the damage", () => {
    expect(lancer.skills.map((s) => s.cooldown)).toEqual([0, 8, 10, 24]);
    expect(lancer.skills.map((s) => s.kind)).toEqual(["Passive", "Skill", "Skill", "Ultimate"]);
    expect(sage.skills[3]?.damage).toBe("m");
    expect(lancer.skills[2]?.heals).toBe(true);
    expect(sage.skills[2]?.shields).toBe(true);
    expect(gunner.skills[2]?.countsAsBasic).toBe(true);
  });

  it("says what a skill grows with in one line", () => {
    expect(skillLine(lancer.skills[1]!)).toBe("Grows with attack.");
    expect(skillLine(lancer.skills[2]!)).toBe("Grows with attack. Heals you.");
    expect(skillLine(lancer.skills[0]!)).toBe("No damage of its own.");
    expect(skillLine(gunner.skills[2]!)).toBe("Grows with attack. Counts as a basic attack.");
  });

  it("tells who lives on basic attacks and who on magic", () => {
    expect([lancer.basic, gunner.basic, sage.basic]).toEqual([0, 2, 0]);
    expect([lancer.magic, gunner.magic, sage.magic]).toEqual([false, false, true]);
  });

  it("keeps six skills of a hero with several forms", () => {
    const many = readHero({
      heroId: 4,
      name: "Twin",
      role: "Assassin",
      skills: Array.from({ length: 9 }, (_, i) => skill(i, `S${i}`, i % 2 ? "CD: 5" : "", i % 2 ? "Deals 100 (+1 Total Magic Power) Magic Damage." : "Changes form.")),
    });
    expect(many.skills).toHaveLength(4);
    expect(many.skills.every((s) => s.cooldown > 0)).toBe(true);
  });
});

describe("an item on a hero", () => {
  it("lights the skills that grow with what it gives", () => {
    const m = match(lancer, thing("blade-of-despair"));
    expect(m.rows.map((r) => r.on)).toEqual([false, true, true, true, true]);
    expect(m.rows[3]?.text).toBe("160 attack adds 160.");
    expect(m.best?.name).toBe("Cleave");
    expect(verdict(lancer, thing("blade-of-despair"), m)).toEqual({ title: "POWERS 4 OF 5", reason: "Attack item, 3,010 gold.", bad: false });
    expect(why(lancer, thing("blade-of-despair"), m)).toBe("Cleave: 160 attack adds 160.");
  });

  it("calls an item for basic attacks half wasted on a hero who fights with skills", () => {
    const m = match(lancer, thing("haas-claws"));
    expect(m.part).toEqual(["Made for basic attacks. Lancer fights with skills."]);
    expect(m.waste).toEqual([]);
    expect(verdict(lancer, thing("haas-claws"), m).title).toBe("HALF WASTED");
    // The same item is fine on someone who does basic attack.
    expect(match(gunner, thing("haas-claws")).part).toEqual([]);
    // With no attack in it at all, nothing is left.
    expect(verdict(lancer, thing("windtalker"), match(lancer, thing("windtalker"))).title).toBe("WASTED");
  });

  it("calls a magic item wasted on a hero with no magic skill", () => {
    const m = match(lancer, thing("holy-crystal"));
    expect(m.waste[0]).toBe("No Lancer skill uses magic power.");
    expect(m.score).toBe(0);
  });

  it("knows a skill that counts as a basic attack sets off hit effects", () => {
    const m = match(gunner, thing("demon-hunter-sword"));
    expect(m.rows[2]?.text).toBe("Counts as a basic attack, so it sets this off.");
    expect(m.rows.at(-1)?.text).toBe("Each hit takes 8% of their current health.");
  });

  it("makes heals and shields bigger, and says which", () => {
    expect(match(lancer, thing("oracle")).rows[2]?.text).toBe("Its heal gets 25% bigger.");
    expect(match(sage, thing("oracle")).rows[2]?.text).toBe("Its shield gets 25% bigger.");
    // The Support emblem is about heals only.
    expect(match(sage, thing("support")).rows[2]?.text).not.toContain("shield");
  });

  it("knows an effect that fades before the next hit is wasted", () => {
    expect(match(sage, thing("genius-wand")).waste[0]).toBe("Its effect fades in 2 seconds. Sage hits too slowly.");
  });

  it("says a talent that needs a Lord does nothing in 1v1", () => {
    const m = match(lancer, thing("seasoned-hunter"));
    expect(verdict(lancer, thing("seasoned-hunter"), m)).toMatchObject({ title: "WASTED", bad: true });
  });

  it("calls a defence item defence when it powers nothing", () => {
    const m = match(gunner, thing("guardian-helmet"));
    expect(verdict(gunner, thing("guardian-helmet"), m)).toEqual({ title: "DEFENCE", reason: "It keeps Gunner alive.", bad: false });
  });
});

describe("a hero's page", () => {
  it("lists what fits, never something wasted", () => {
    const g = heroGuide(lancer, catalogue.things);
    expect(g.fits).toHaveLength(5);
    expect(g.fits[0]?.thing.key).toBe("blade-of-despair");
    expect(g.fits.every((p) => !p.match.waste.length && !p.match.part.length && p.thing.kind === "ITEM")).toBe(true);
  });

  it("groups the wasted items by the reason", () => {
    const g = heroGuide(lancer, catalogue.things);
    expect(g.wasted[0]?.reason).toBe("Made for basic attacks. Lancer fights with skills.");
    expect(g.wasted[0]?.picks.map((p) => p.thing.key)).toContain("haas-claws");
    expect(g.wasted[1]?.reason).toBe("No Lancer skill uses magic power.");
    expect(g.wasted.every((w) => w.picks.length <= 6)).toBe(true);
  });

  it("picks one emblem and one talent of each kind", () => {
    const g = heroGuide(gunner, catalogue.things);
    expect(g.runes.map((p) => p.thing.kind)).toEqual(["EMBLEM", "TALENT_1", "TALENT_2", "TALENT_3"]);
    expect(g.runes[0]?.thing.key).toBe("marksman");
    expect(g.runes.every((p) => !p.thing.tags.dead)).toBe(true);
  });
});

describe("an item's page", () => {
  const heroes = [lancer, gunner, sage];

  it("says what each stat means", () => {
    const g = thingGuide(thing("golden-staff"), catalogue.things, catalogue.pairs, heroes);
    expect(g.gives).toEqual([
      { value: "55 attack", means: "Basic attacks and attack skills hit harder." },
      { value: "15% attack speed", means: "More basic attacks." },
    ]);
  });

  it("lists what it goes with and what not to pair it with", () => {
    const g = thingGuide(thing("golden-staff"), catalogue.things, catalogue.pairs, heroes);
    expect(g.goesWith.map((l) => l.thing.key)).toContain("demon-hunter-sword");
    expect(g.avoid.map((l) => l.thing.key)).toContain("haas-claws");
    expect(g.goesWith.length).toBeLessThanOrEqual(3);
  });

  it("puts the hero it powers most first, and leaves out the ones it is wasted on", () => {
    const g = thingGuide(thing("golden-staff"), catalogue.things, catalogue.pairs, heroes);
    expect(g.heroes[0]?.name).toBe("Gunner");
    expect(g.heroes.map((h) => h.name)).not.toContain("Sage");
  });

  it("shows no heroes for a talent that is dead in 1v1", () => {
    const g = thingGuide(thing("focusing-mark"), catalogue.things, catalogue.pairs, heroes);
    expect(g.heroes).toEqual([]);
    expect(g.note).toBe("You have no teammates in 1v1.");
  });
});

describe("the catalogue", () => {
  it("has every item, emblem and talent once, and only pairs it knows", () => {
    const keys = catalogue.things.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(catalogue.things.filter((t) => t.kind === "ITEM")).toHaveLength(54);
    expect(catalogue.things.filter((t) => t.kind === "EMBLEM")).toHaveLength(7);
    expect(catalogue.things.filter((t) => t.kind.startsWith("TALENT"))).toHaveLength(26);
    for (const p of catalogue.pairs) expect(keys).toEqual(expect.arrayContaining([p.a, p.b]));
  });
});
