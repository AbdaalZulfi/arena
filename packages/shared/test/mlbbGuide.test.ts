import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  because,
  facing,
  heroGuide,
  match,
  profile,
  readHero,
  readSkill,
  reasons,
  skillLine,
  skillName,
  statLine,
  thingGuide,
  verdict,
  versus,
  why,
  type GuideAnswer,
  type GuidePair,
  type GuideThing,
} from "../src";

// Our own catalogue, as the API serves it; the heroes below are made up, written the way the game writes skills.
const catalogue = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../api/src/main/resources/mlbb/guide.json", import.meta.url)), "utf8"),
) as { things: GuideThing[]; pairs: GuidePair[]; answers: GuideAnswer[] };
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

/** The same fighter as Moonton would tag a diver: tries to kill in one combo. */
const duelist = readHero({
  heroId: 5,
  name: "Duelist",
  role: "Fighter",
  specialities: ["Charge", "Burst"],
  skills: [
    skill(0, "Watchful Eye", "", "Marks a nearby enemy hero every 7s."),
    skill(1, "Sweep", "CD: 8", "Deals 200 (+0.6 Total Physical Attack) Physical Damage and stuns targets."),
    skill(2, "Lunge", "CD: 10", "Charges, dealing 135 (+0.6 Total Physical Attack) Physical Damage."),
    skill(3, "Cleave", "CD: 24", "Deals 325 (+1 Total Physical Attack) Physical Damage."),
  ],
});

/** All health, and heals. */
const wall = readHero({
  heroId: 6,
  name: "Wall",
  role: "Tank",
  durability: 100,
  skills: [
    skill(0, "Thick Hide", "", "Recovers 2% Max HP every second."),
    skill(1, "Slam", "CD: 7", "Deals 150 (+8% Max HP) Magic Damage."),
    skill(2, "Roar", "CD: 30", "Deals 300 (+10% Max HP) Magic Damage and taunts."),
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
    // Skills are called by their slot, the name in quotes after it.
    expect(lancer.skills.map((s) => s.label)).toEqual(["Passive", "Skill 1", "Skill 2", "Ultimate"]);
    expect(skillName(lancer.skills[2]!)).toBe("Skill 2 “Lunge”");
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
    expect(verdict(lancer, thing("blade-of-despair"), m)).toEqual({ title: "POWERS 4 OF 5", reason: "Attack item.", bad: false });
    expect(why(lancer, thing("blade-of-despair"), m)).toBe("Ultimate “Cleave”: 160 attack adds 160.");
    expect(m.rows.map((r) => r.label)).toEqual(["Passive", "Skill 1", "Skill 2", "Ultimate", null]);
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
  it("lists what goes with the hero, attack or defence, never something wasted and never boots", () => {
    const g = heroGuide(lancer, catalogue.things, catalogue.pairs);
    expect(g.damage).toHaveLength(4);
    expect(g.damage[0]?.thing.key).toBe("blade-of-despair");
    const all = [...g.damage, ...g.defence];
    expect(all.every((p) => !p.match.waste.length && !p.match.part.length && p.thing.kind === "ITEM")).toBe(true);
    expect(all.filter((p) => p.thing.category === "Boots")).toEqual([]);
    expect(g.damage.every((p) => !p.thing.tags.defence)).toBe(true);
  });

  it("lists a defence item only when it does something for the hero's own skills", () => {
    const g = heroGuide(lancer, catalogue.things, catalogue.pairs);
    // Lancer heals with Lunge, so Oracle belongs; plain armour does not.
    expect(g.defence.map((p) => p.thing.key)).toContain("oracle");
    expect(g.defence.every((p) => p.thing.tags.defence && p.match.score > 0)).toBe(true);
    expect(g.defence.map((p) => p.thing.key)).not.toContain("antique-cuirass");
    expect(g.defence.length).toBeLessThanOrEqual(3);
  });

  it("never lists two items that don't add up", () => {
    for (const hero of [lancer, gunner, sage, wall]) {
      const keys = heroGuide(hero, catalogue.things, catalogue.pairs).damage.map((p) => p.thing.key);
      for (const pair of catalogue.pairs.filter((x) => !x.good)) expect(keys.includes(pair.a) && keys.includes(pair.b)).toBe(false);
    }
  });

  it("groups the wasted items by the reason", () => {
    const g = heroGuide(lancer, catalogue.things, catalogue.pairs);
    expect(g.wasted[0]?.reason).toBe("Made for basic attacks. Lancer fights with skills.");
    expect(g.wasted[0]?.picks.map((p) => p.thing.key)).toContain("haas-claws");
    expect(g.wasted[1]?.reason).toBe("No Lancer skill uses magic power.");
    expect(g.wasted.every((w) => w.picks.length <= 8)).toBe(true);
  });

  it("picks one emblem and one talent of each kind", () => {
    const g = heroGuide(gunner, catalogue.things, catalogue.pairs);
    expect(g.runes.map((p) => p.thing.kind)).toEqual(["EMBLEM", "TALENT_1", "TALENT_2", "TALENT_3"]);
    expect(g.runes[0]?.thing.key).toBe("marksman");
    expect(g.runes.every((p) => !p.thing.tags.dead)).toBe(true);
  });
});

describe("why an item suits a hero", () => {
  it("builds each reason from the hero's own skills, called by their slot", () => {
    expect(reasons(lancer, thing("blade-of-despair"))).toEqual(["3 of Lancer’s skills grow with attack. Ultimate “Cleave” gains 160."]);
    expect(reasons(lancer, thing("war-axe"))[0]).toBe("It builds while Lancer keeps hitting, and Skill 1 “Sweep” is back every 8s.");
    expect(reasons(lancer, thing("oracle"))[0]).toBe("Skill 2 “Lunge” heals Lancer, and this makes it 25% bigger.");
    expect(reasons(sage, thing("oracle"))[0]).toBe("Skill 2 “Ward” shields Sage, and this makes it 25% bigger.");
    expect(reasons(gunner, thing("golden-staff"))[0]).toBe("Gunner fights with basic attacks, so this goes off all the time.");
    expect(reasons(sage, thing("lightning-truncheon"))[0]).toBe("Skill 1 “Bolt” is back every 5s, so this is ready each time.");
  });

  it("says how much sooner the longest skill comes back", () => {
    expect(reasons(lancer, thing("hunter-strike"))).toContain("Lancer lives on skills. Ultimate “Cleave” comes back 2.4s sooner.");
  });

  it("gives no reason for something wasted", () => {
    expect(reasons(lancer, thing("holy-crystal"))).toEqual([]);
    expect(reasons(lancer, thing("haas-claws"))).toEqual([]);
    // The one-liner still explains it.
    expect(because(lancer, thing("holy-crystal"))).toBe("No Lancer skill uses magic power.");
  });

  it("writes what a thing gives in one line", () => {
    expect(statLine(thing("golden-staff"))).toBe("55 attack, 15% attack speed");
    expect(statLine(thing("war-axe"), 2).split(", ")).toHaveLength(2);
  });
});

describe("facing a hero", () => {
  it("reads what the enemy is like", () => {
    expect(profile(sage)).toMatchObject({ magic: true, mixed: false, basic: false, burst: false, tank: false, heal: null });
    expect(profile(gunner)).toMatchObject({ magic: false, basic: true });
    expect(profile(lancer).heal?.name).toBe("Lunge");
    expect(profile(duelist).burst).toBe(true);
    // Moonton's word is only read for heroes who fight with skills.
    expect(profile(readHero({ heroId: 7, name: "Sniper", role: "Marksman", specialities: ["Finisher"], skills: [skill(0, "Aim", "", "Basic Attack deals more.")] })).burst).toBe(false);
    expect(profile(wall)).toMatchObject({ tank: true, magic: true });
  });

  it("answers magic with magic defence, and never with boots", () => {
    const g = facing(sage, catalogue.things, catalogue.answers);
    expect(g[0]?.says).toBe("Sage hits with magic.");
    expect(g[0]?.picks.map((x) => x.thing.key)).toEqual(["radiant-armor", "athenas-shield"]);
    expect(g.flatMap((x) => x.picks).filter((x) => x.thing.category === "Boots")).toEqual([]);
  });

  it("answers basic attacks, healing, a combo and a lot of health each with their own items", () => {
    expect(facing(gunner, catalogue.things, catalogue.answers)[0]).toMatchObject({ fact: "BASIC", says: "Gunner fights with basic attacks." });
    const lance = facing(lancer, catalogue.things, catalogue.answers);
    expect(lance.map((x) => x.fact)).toEqual(["PHYSICAL", "HEAL"]);
    expect(lance[1]?.says).toBe("Lancer heals with Skill 2 “Lunge”.");
    expect(lance[1]?.picks.map((x) => x.thing.key)).toEqual(["dominance-ice", "sea-halberd", "glowing-wand"]);
    const duel = facing(duelist, catalogue.things, catalogue.answers);
    expect(duel.map((x) => x.fact)).toEqual(["PHYSICAL", "BURST"]);
    // A physical combo can also be sat out.
    expect(duel[1]?.picks.map((x) => x.thing.key)).toEqual(["immortality", "winter-crown", "wind-of-nature"]);
    expect(facing(wall, catalogue.things, catalogue.answers).map((x) => x.fact)).toEqual(["MAGIC", "HEAL", "TANK"]);
  });
});

describe("a build for one fight", () => {
  const fight = (a: typeof lancer, e: typeof lancer) => versus(a, e, catalogue.things, catalogue.pairs, catalogue.answers);

  it("is five items, never boots, never the same one twice", () => {
    for (const a of [lancer, gunner, sage, duelist, wall]) {
      for (const e of [lancer, gunner, sage, duelist, wall]) {
        if (a === e) continue;
        const keys = fight(a, e).rows.map((r) => r.thing.key);
        expect(keys).toHaveLength(5);
        expect(new Set(keys).size).toBe(5);
        expect(fight(a, e).rows.filter((r) => r.thing.category === "Boots")).toEqual([]);
        for (const pair of catalogue.pairs.filter((x) => !x.good)) expect(keys.includes(pair.a) && keys.includes(pair.b)).toBe(false);
      }
    }
  });

  it("buys magic defence against a mage and says to leave armour", () => {
    const f = fight(lancer, sage);
    expect(f.rows.filter((r) => r.forEnemy).map((r) => r.thing.key)).toContain("radiant-armor");
    expect(f.rows.slice(0, 3).every((r) => !r.thing.tags.defence)).toBe(true);
    expect(f.skip[0]?.reason).toBe("Sage hits with magic. Armour does nothing.");
    expect(f.skip[0]?.things.map((t) => t.key)).toEqual(["blade-armor", "chastise-pauldron", "antique-cuirass"]);
    expect(f.skip.map((s) => s.reason)).toContain("Sage doesn’t heal, so there is nothing to cut.");
  });

  it("cuts a healer's healing with an item that suits the buyer", () => {
    // An attack hero buys the attack one, a mage the magic one.
    expect(fight(gunner, lancer).rows[0]).toMatchObject({ forEnemy: true, why: "Cuts healing to 60%." });
    expect(fight(gunner, lancer).rows[0]?.thing.key).toBe("sea-halberd");
    expect(fight(sage, lancer).rows[0]?.thing.key).toBe("glowing-wand");
    // And never a second item that cuts healing.
    expect(fight(gunner, lancer).rows.map((r) => r.thing.key)).not.toContain("dominance-ice");
  });

  it("says to leave magic defence and basic-attack answers against a fighter who uses skills", () => {
    const f = fight(sage, duelist);
    expect(f.skip.map((s) => s.reason)).toEqual([
      "Duelist hits with physical damage. Magic defence does nothing.",
      "Duelist fights with skills, not basic attacks.",
      "Duelist doesn’t heal, so there is nothing to cut.",
    ]);
    expect(f.rows.filter((r) => r.forEnemy).map((r) => r.thing.key)).toEqual(["antique-cuirass", "immortality"]);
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
    for (const a of catalogue.answers) expect(keys).toContain(a.thing);
    // Boots are never advised, so none may sit in the answers.
    expect(catalogue.answers.filter((a) => thing(a.thing).category === "Boots")).toEqual([]);
  });
});
