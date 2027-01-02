import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  because,
  facing,
  guideDifferences,
  heroGuide,
  heroRecords,
  match,
  profile,
  rankHand,
  readHero,
  readSkill,
  readStatLine,
  reasons,
  skillLabels,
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

/** Two forms: physical on foot, then an ultimate that lifts her into a magic form with its own two skills and lifesteal. */
const rider = readHero({
  heroId: 8,
  name: "Rider",
  role: "Tank",
  durability: 90,
  skills: [
    skill(0, "Charged", "", "After each skill cast, her hits deal (+0.2 Total Magic Power) (+ 3% target's Max HP) extra Magic Damage."),
    skill(1, "Stomp", "CD: 8.5", "Deals 210 (+0.1 Max HP) Physical Damage and knocks enemies airborne."),
    skill(2, "Rush", "CD: 10", "Charges, dealing 90 (+0.03 Max HP) Physical Damage."),
    skill(3, "Take Wing", "CD: 40", "Leaves her mount for up to 6s, her Basic Attacks dealing 120 (+0.3 Total Magic Power) Magic Damage. She gains a 300 (+0.1 Max HP) shield, 40% - 120% extra Attack Speed, and 5% - 20% Hybrid Lifesteal, more the angrier she is, and converts each point of Extra Physical Defense and Extra Magic Defense into 3.5 Magic Power."),
    skill(4, "Judgement", "CD: 5", "Deals 170 (+0.4 Total Magic Power) Magic Damage to enemies hit."),
    skill(5, "Bolt", "CD: 10", "Deals 150 (+0.5 Total Magic Power) Magic Damage to the first enemy hero hit."),
  ],
});

/** A marksman whose basic attack is one big shot after each skill, and can crit; one skill has an odd magic ratio. */
const sharpshooter = readHero({
  heroId: 10,
  name: "Sharpshooter",
  role: "Marksman",
  skills: [
    skill(0, "Second Shot", "", "After each skill cast, his next Basic Attack within 4s deals 150 (+1 Total Physical Attack) Physical Damage. The part that grows with attack can Crit."),
    skill(1, "Fan Fire", "CD: 8", "Fires 5 bullets, each dealing 250 (+0.85 Total Physical Attack) Physical Damage."),
    skill(2, "Net", "CD: 10", "Deals 140 (+0.3 Total Physical Attack) (+1.5 Total Magic Power) Physical Damage and immobilizes the first enemy hit."),
    skill(3, "Grenade", "CD: 1.5", "Deals 280 (+1 Total Physical Attack) Physical Damage."),
  ],
});

/** A tank whose health from items counts for more. */
const oak = readHero({
  heroId: 11,
  name: "Oak",
  role: "Tank",
  skills: [
    skill(0, "Thorns", "", "When he takes damage he may deal 55 (+ 1.8% of his Max HP) Magic Damage. His HP obtained from equipment and emblems is increased by 30%."),
    skill(1, "Vines", "CD: 8", "Deals 200 (+0.5 Total Magic Power) Magic Damage."),
    skill(2, "Strike", "CD: 14", "Deals 300 (+0.6 Total Magic Power) Magic Damage and recovers 240 HP."),
    skill(3, "Grove", "CD: 50", "Taunts and deals 100 (+0.3 Total Magic Power) Magic Damage 4 times."),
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

  it("finds the ultimate of a hero with forms, and starts a form's skills again at Skill 1", () => {
    expect(rider.skills.map((s) => s.label)).toEqual(["Passive", "Skill 1", "Skill 2", "Ultimate", "Skill 1", "Skill 2"]);
    expect(rider.skills.map((s) => s.kind)).toEqual(["Passive", "Skill", "Skill", "Ultimate", "Skill", "Skill"]);
    const cds = (...list: string[]) => list.map((cooldown, i) => ({ name: `S${i}`, cooldown }));
    // Five skills: a third skill before the ultimate, or after it.
    expect(skillLabels(cds("", "CD: 6", "CD: 12", "CD: 14", "CD: 85"))).toEqual(["Passive", "Skill 1", "Skill 2", "Skill 3", "Ultimate"]);
    expect(skillLabels(cds("", "CD: 8", "CD: 6.5", "CD: 36", "CD: 23"))).toEqual(["Passive", "Skill 1", "Skill 2", "Ultimate", "Skill 3"]);
    // A form whose third skill sits on the ultimate's button, and a form change with no long cooldown.
    expect(skillLabels(cds("", "CD: 6", "CD: 10", "CD: 30", "CD: 10", "CD: 6", "CD: 40")).slice(3)).toEqual(["Ultimate", "Skill 1", "Skill 2", "Ultimate"]);
    expect(skillLabels(cds("", "CD: 7", "CD: 10", "CD: 7.5", "CD: 15", "CD: 10", "CD: 7.5")).slice(3)).toEqual(["Ultimate", "Skill 1", "Skill 2", "Ultimate"]);
    // The same skill listed again keeps its button.
    const twice = [..."abcd"].map((name, i) => ({ name, cooldown: i === 3 ? "CD: 36" : i ? "CD: 9" : "" }));
    expect(skillLabels([...twice, twice[2]!, twice[3]!]).slice(4)).toEqual(["Skill 2", "Ultimate"]);
    // Three skills on one cooldown and nothing long: no ultimate at all.
    expect(skillLabels(cds("", "CD: 9", "CD: 9", "CD: 9", "CD: 0", "CD: 0", "CD: 0"))).toEqual(["Passive", "Skill 1", "Skill 2", "Skill 3", "Skill 1", "Skill 2", "Skill 3"]);
  });

  it("counts lifesteal or spell vamp a skill gives as healing, when it is a real amount", () => {
    const gives = (text: string) => readSkill(skill(1, "X", "CD: 9", text), 1, 4).steals;
    expect(rider.skills[3]).toMatchObject({ steals: true, heals: false });
    expect(gives("Passive: He permanently gains 12% Hybrid Lifesteal. Active: Deals 100 Physical Damage.")).toBe(true);
    expect(gives("She gains 80% Attack Speed and 35% Lifesteal inside the ring.")).toBe(true);
    expect(gives("He gains 12% extra Hybrid Lifesteal for 4s each time a skill hits an enemy hero.")).toBe(true);
    // Small, but it stacks.
    expect(gives("He gains 6% Hybrid Lifesteal for each enemy hero nearby, stacking up to 30%.")).toBe(true);
    expect(gives("Raising her Movement Speed by 1% and Spell Vamp by 1.5% per stack, up to 8 times.")).toBe(true);
    // Too little to buy an item against, a rule about lifesteal, and a ratio.
    expect(gives("Passive: He permanently gains 4% Spell Vamp. Active: Throws 2 blades.")).toBe(false);
    expect(gives("Enhanced Basic Attacks only benefit from 50% Spell Vamp.")).toBe(false);
    expect(gives("Her skills have a 75% Spell Vamp Ratio.")).toBe(false);
    expect(gives("She gains Spell Vamp equal to 100% of her Lifesteal.")).toBe(false);
  });

  it("tells one big shot after a skill from a stream of fast hits", () => {
    // Owner 2026-12-27: Clint and Lesley were offered attack-speed items; Miya is the one who wants them.
    expect(sharpshooter).toMatchObject({ basic: 2, heavy: true, crits: true });
    expect(gunner).toMatchObject({ basic: 2, heavy: false, crits: false });
    const staff = match(sharpshooter, thing("golden-staff"));
    expect(verdict(sharpshooter, thing("golden-staff"), staff)).toMatchObject({ title: "HALF WASTED", reason: "Made for a stream of fast hits. Sharpshooter lands one big hit after each skill." });
    expect(match(gunner, thing("golden-staff")).part).toEqual([]);
    const build = heroGuide(sharpshooter, catalogue.things, catalogue.pairs);
    expect(build.damage.map((p) => p.thing.key)).toContain("berserkers-fury");
    // What follows a skill counts for more than what needs many hits.
    expect(match(sharpshooter, thing("endless-battle")).score).toBeGreaterThan(staff.score);
    expect(build.damage.filter((p) => p.thing.stats.as && p.thing.tags.hit)).toEqual([]);
    expect(reasons(sharpshooter, thing("berserkers-fury"))).toContain("Passive “Second Shot” can crit. This adds 25% to the chance.");
  });

  it("does not let one odd ratio make a magic item fit an attack hero", () => {
    expect(match(sharpshooter, thing("feather-of-heaven")).waste).toEqual(["Sharpshooter fights with attack, not magic power."]);
    expect(match(sage, thing("blade-of-despair")).waste[0]).toBe("No Sage skill uses attack.");
  });

  it("reads health from items counting for more, and defence turned into power", () => {
    expect(oak.skills[0]?.hpBonus).toBe(30);
    expect(reasons(oak, thing("cursed-helmet"))[0]).toBe("Passive “Thorns” makes health from items 30% bigger. This item’s 1,200 counts as 1,560.");
    expect(rider.skills[3]?.defPower).toEqual({ per: 3.5, stat: "magic power" });
    expect(reasons(rider, thing("dominance-ice"))[0]).toBe("Ultimate “Take Wing” turns defence into magic power. This item’s 80 becomes 280.");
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

  it("reads a marksman who shoots with skills as a skill hero", () => {
    const shots = [skill(0, "Energy", "", "His weapons run on energy."), skill(1, "Burst Fire", "CD: 0.3", "Fires 6 shots, each dealing 60 (+0.45 Total Physical Attack) Physical Damage."), skill(2, "Cannon", "CD: 0.6", "Deals 150 (+1.1 Total Physical Attack) Physical Damage.")];
    const hunter = readHero({ heroId: 9, name: "Hunter", role: "Marksman", specialities: ["Burst"], skills: shots });
    expect(hunter.basic).toBe(0);
    expect(profile(hunter)).toMatchObject({ basic: false, burst: true });
    expect(facing(hunter, catalogue.things, catalogue.answers).map((x) => x.fact)).toEqual(["PHYSICAL", "BURST"]);
    expect(gunner.basic).toBe(2);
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

  it("answers lifesteal from a skill the same way as a heal", () => {
    // Owner 2026-12-27: Edith's ultimate gives her lifesteal and the page said she doesn't heal.
    expect(profile(rider).heal?.name).toBe("Take Wing");
    const g = facing(rider, catalogue.things, catalogue.answers);
    expect(g.find((x) => x.fact === "HEAL")?.says).toBe("Rider gets lifesteal from Ultimate “Take Wing”.");
    expect(g.find((x) => x.fact === "HEAL")?.picks.map((x) => x.thing.key)).toEqual(["dominance-ice", "sea-halberd", "glowing-wand"]);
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
    // Sage has a shield, and what cuts healing cuts shields: only a hero with neither gives it nothing to do.
    expect(f.skip.map((s) => s.reason).join(" ")).not.toContain("nothing to cut");
    expect(fight(lancer, duelist).skip.map((s) => s.reason)).toContain("Duelist doesn’t heal, so there is nothing to cut.");
  });

  it("reads a hero who deals both kinds in one skill and turns her shield into health (owner's Esmeralda, 2027-01-02)", () => {
    const twin = readHero({
      heroId: 20,
      name: "Twin",
      role: "Tank",
      durability: 90,
      specialities: ["Regen", "Mixed Damage"],
      skills: [
        skill(0, "Casket", "", "Dust deals Physical Damage while Frost deals Magic Damage. Each Basic Attack deals (+1.0 Total Physical Attack) Physical Damage and 100 (+0.75 Total Magic Power) Magic Damage. The damage dealt by Twin ignores all shield effects and gradually converts her shield into HP."),
        skill(1, "Frost Shield", "CD: 8", "Twin gains a 500 (+1.5 Total Magic Power) shield and 40% Movement Speed."),
        skill(2, "Dance", "CD: 4.5", "Deals 220 (+0.6 Total Physical Attack) Physical Damage and 280 (+1.2 Total Magic Power) Magic Damage to nearby enemies."),
        skill(3, "Fall", "CD: 30", "Deals 350 (+0.9 Total Physical Attack) Physical Damage, then 350 (+1.4 Total Magic Power) Magic Damage."),
      ],
    });
    expect(twin.skills[2]?.deals).toEqual(["p", "m"]);
    expect(profile(twin)).toMatchObject({ magic: true, mixed: true, hitsMagic: true, hitsPhysical: true, ignoresShields: true, plainHits: false });
    expect(profile(twin).heal?.label).toBe("Passive");
    expect(profile(twin).shield?.label).toBe("Skill 1");

    const f = fight(oak, twin);
    const keys = f.rows.map((r) => r.thing.key);
    // One item for both defences and the cut, then the side she leans to; nothing else that cuts healing.
    expect(f.rows.find((r) => r.thing.key === "dominance-ice")?.why).toBe("Both defences in one item. Cuts healing and shields near you to 60%.");
    expect(keys).toContain("radiant-armor");
    expect(keys).not.toContain("glowing-wand");
    expect(f.rows).toHaveLength(5);
    // Somebody whose magic ticks all the time cuts it with Glowing Wand, which adds damage; then one defence for each kind.
    const slime = readHero({
      heroId: 21,
      name: "Slime",
      role: "Tank",
      skills: [
        skill(0, "Stick", "", "Slows enemies."),
        skill(1, "Slam", "CD: 10", "Deals 80 (+0.8 Total Magic Power) Magic Damage and recovers 2.5% Max HP."),
        skill(2, "Spread", "CD: 12", "For the next 4s, deals 80 (+0.15 Total Magic Power) Magic Damage every 0.25s to enemies it touches."),
        skill(3, "Grab", "", "Attaches itself to the target, recovering 20% Max HP."),
      ],
    });
    const s = fight(slime, twin).rows.map((r) => r.thing.key);
    expect(s).toContain("glowing-wand");
    expect(s).not.toContain("dominance-ice");
    expect(s).toEqual(expect.arrayContaining(["radiant-armor", "antique-cuirass"]));
    expect(s).not.toContain("athenas-shield");
    // None of the three things the page used to say.
    expect(f.skip.map((s) => s.reason)).toEqual(["Twin’s damage goes through shields. A shield won’t save you."]);
    expect(f.skip[0]?.things.map((t) => t.key)).toEqual(["blood-wings", "flask-of-the-oasis", "rose-gold-meteor"]);
    // Magic items work for her own build as well.
    expect(match(twin, thing("glowing-wand")).waste).toEqual([]);
  });

  it("never lists an item under both buy and skip", () => {
    const all = [lancer, gunner, duelist, wall, sage, rider, sharpshooter, oak];
    for (const a of all) {
      for (const e of all) {
        const f = fight(a, e);
        const bought = f.rows.map((r) => r.thing.key);
        expect(f.skip.flatMap((s) => s.things).filter((t) => bought.includes(t.key))).toEqual([]);
      }
    }
  });

  it("never says a defence does nothing against a hero who deals both kinds of damage", () => {
    // Mostly magic, but two of her skills are physical: armour still does something.
    expect(profile(rider)).toMatchObject({ magic: true, mixed: false, hitsMagic: true, hitsPhysical: true });
    const f = fight(gunner, rider);
    expect(f.skip.map((s) => s.reason).filter((r) => /does nothing|doesn’t heal/.test(r))).toEqual([]);
    expect(f.rows[0]?.thing.key).toBe("sea-halberd");
  });

  it("warns that health feeds a skill that takes a share of it", () => {
    expect(profile(rider).maxHp?.name).toBe("Charged");
    const f = fight(gunner, rider);
    const warned = f.skip.find((s) => s.reason === "Rider’s Passive “Charged” takes a share of your max health. More health feeds it.");
    expect(warned?.things.map((t) => t.key).sort()).toEqual(["cursed-helmet", "guardian-helmet"]);
    expect(f.rows.filter((r) => (r.thing.stats.hp ?? 0) >= 1000)).toEqual([]);
    expect(profile(lancer).maxHp?.name).toBe("Cleave");
    expect(profile(duelist).maxHp).toBeNull();
  });

  it("builds a tank the other way round: more defence than damage", () => {
    // Owner 2026-12-27: Belerick was offered four mage items; what won was health and defence.
    const page = heroGuide(oak, catalogue.things, catalogue.pairs);
    expect(page.defenceFirst).toBe(true);
    expect(page.damage).toHaveLength(2);
    expect(page.defence).toHaveLength(5);
    expect(page.defence.map((p) => p.thing.key)).toEqual(expect.arrayContaining(["cursed-helmet", "guardian-helmet", "oracle"]));
    expect(heroGuide(lancer, catalogue.things, catalogue.pairs).defenceFirst).toBe(false);
    const rows = fight(oak, sage).rows;
    expect(rows.filter((r) => r.thing.tags.defence)).toHaveLength(3);
    expect(fight(lancer, sage).rows.filter((r) => r.thing.tags.defence)).toHaveLength(2);
  });

  it("cuts a healer's healing with an item that suits the buyer", () => {
    // An attack hero buys the attack one, a mage the magic one.
    expect(fight(gunner, lancer).rows[0]).toMatchObject({ forEnemy: true, why: "Cuts healing and shields to 60%." });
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

describe("our numbers against the game's", () => {
  it("reads the game's stat lines as our codes", () => {
    expect(readStatLine("+80 Extra Physical Attack")).toEqual(["ad", 80]);
    expect(readStatLine("+20% Hybrid Lifesteal")).toEqual(["hl", 20]);
    expect(readStatLine("+10% Lifesteal")).toEqual(["ls", 10]);
    expect(readStatLine("+400 Extra Max HP")).toEqual(["hp", 400]);
    expect(readStatLine("+12 HP Regen")).toEqual(["rg", 12]);
    expect(readStatLine("+6 Mana Regen")).toEqual(["mr", 6]);
    expect(readStatLine("+400 Mana")).toEqual(["mana", 400]);
    expect(readStatLine("+20 Movement Speed")).toEqual(["ms", 20]);
    expect(readStatLine("+5% Movement Speed")).toEqual(["msp", 5]);
    expect(readStatLine("+60 Adaptive Attack")).toEqual(["aa", 60]);
    expect(readStatLine("+10% Cooldown Reduction")).toEqual(["cdr", 10]);
    expect(readStatLine("+10 Magic Penetration")).toEqual(["mpen", 10]);
    expect(readStatLine("+40% Magic Penetration")).toEqual(["mpp", 40]);
    // A stat we keep no number for.
    expect(readStatLine("+40% Crit Damage")).toBeNull();
    expect(readStatLine("Unique")).toBeNull();
  });

  it("lists only the numbers that differ, for things the game's words have arrived for", () => {
    const axe = { ...thing("war-axe"), game: { stats: ["+35 Extra Physical Attack", "+400 Extra Max HP", "+10% Cooldown Reduction", "+8% Hybrid Lifesteal"], text: "" } };
    const staff = { ...thing("golden-staff"), game: { stats: ["+60 Extra Physical Attack", "+15% Extra Attack Speed", "+5% Lifesteal", "+40% Crit Damage"], text: "" } };
    const untouched = thing("oracle");
    expect(guideDifferences([axe, untouched])).toEqual([]);
    expect(guideDifferences([axe, staff, untouched]).map((d) => [d.thing.key, d.stat, d.ours, d.game])).toEqual([
      ["golden-staff", "attack", 55, 60],
      ["golden-staff", "lifesteal", null, 5],
    ]);
    // Checked in the game's shop and kept: quiet until the game's text says something else again.
    const kept = { ...staff, settled: { ad: 60 } };
    expect(guideDifferences([kept]).map((d) => d.stat)).toEqual(["lifesteal"]);
    const moved = { ...kept, game: { stats: ["+65 Extra Physical Attack", "+15% Extra Attack Speed"], text: "" } };
    expect(guideDifferences([moved]).map((d) => [d.stat, d.game])).toEqual([["attack", 65]]);
  });
});

describe("a hand, best first", () => {
  const m = (c1: number, c2: number, winner: 1 | 2 | null) => ({ player1Id: 1, player2Id: 2, character1Id: c1, character2Id: c2, winnerId: winner });

  it("counts a hero's league matches by the stored winner, and leaves out a match without one", () => {
    const records = heroRecords([m(10, 20, 1), m(10, 30, 2), m(20, 10, 1), m(40, 10, null)]);
    expect(records.get(10)).toEqual({ games: 3, wins: 1 });
    expect(records.get(20)).toEqual({ games: 2, wins: 1 });
    expect(records.get(30)).toEqual({ games: 1, wins: 1 });
    expect(records.has(40)).toBe(false);
  });

  it("ranks by our own record, and by the game's ranked rate for a hero the league hasn't played", () => {
    const records = heroRecords([m(10, 20, 1), m(10, 30, 2), m(20, 10, 1)]);
    const ranked = (id: number) => ({ 10: 0.6, 20: 0.4, 50: 0.52, 60: 0.5 })[id] ?? null;
    // 30 won its only match; 20 is one for two; 50 and 60 have no league match; 10 is one for three; 70 is unknown.
    expect(rankHand([10, 20, 30, 50, 60, 70], records, ranked)).toEqual([
      { heroId: 30, rate: 1, league: true, games: 1 },
      { heroId: 50, rate: 0.52, league: false, games: 0 },
      { heroId: 20, rate: 0.5, league: true, games: 2 },
      { heroId: 60, rate: 0.5, league: false, games: 0 },
      { heroId: 10, rate: 1 / 3, league: true, games: 3 },
      { heroId: 70, rate: null, league: false, games: 0 },
    ]);
    // The same number: the hand's own order.
    expect(rankHand([60, 61], new Map(), () => 0.5).map((r) => r.heroId)).toEqual([60, 61]);
  });
});
