import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MEAL_IDEAS, TAG_EVIDENCE } from "@/data/food/catalogue";
import { EVIDENCE_NOTES } from "@/data/evidence/catalogue";
import { DEMO_PROFILE_ID, DEMO_REVIEWER_ID } from "@/data/synthetic/dataset";
import { DEFAULT_FOOD_PREFERENCES, type FoodPreferences } from "@/lib/domain";
import { DrizzleRepository } from "@/server/data/drizzle-repository";
import { SeedRepository } from "@/server/data/seed-repository";
import { createMigratedPglite } from "@/server/db/pglite";
import { seedDatabase } from "@/server/db/seed";
import { allowedMeals, alternatives, excludedBy, foodContext, historySummary, mealPlan, shoppingList, suggest } from "@/server/food/engine";
import { ingestBloodReport } from "@/server/ingestion/service";
import { generatePlan } from "@/server/recommendations/service";
import { buildTimeline } from "@/server/timeline/service";
import { buildDigitalTwin, danglingRelationships, neighbours, type TwinInput } from "@/server/twin/digital-twin";
import { exploreScenario, SCENARIOS } from "@/server/twin/scenarios";

const ASOF = "2026-11-29";
const prefs = (p: Partial<FoodPreferences>): FoodPreferences => ({ ...DEFAULT_FOOD_PREFERENCES, ...p });

async function twinInput(repo: SeedRepository): Promise<TwinInput> {
  const [profile, biomarkers, wearables, symptoms, documents, history, plan, timeline] = await Promise.all([
    repo.getProfile(DEMO_PROFILE_ID),
    repo.listBiomarkers(DEMO_PROFILE_ID),
    repo.listWearableMetrics(DEMO_PROFILE_ID),
    repo.listSymptoms(DEMO_PROFILE_ID),
    repo.listDocuments(DEMO_PROFILE_ID),
    repo.listActionHistory(DEMO_PROFILE_ID),
    repo.getActivePlan(DEMO_PROFILE_ID),
    buildTimeline(repo, DEMO_PROFILE_ID),
  ]);
  return { profile: profile!, biomarkers, wearables, symptoms, documents, history, plan, timeline };
}

describe("M6.1/M6.2 digital twin", () => {
  it("references canonical records (ids, provenance, freshness) instead of copying them", async () => {
    const repo = new SeedRepository();
    await ingestBloodReport(DEMO_PROFILE_ID, { name: "r.pdf", type: "application/pdf", bytes: new Uint8Array(readFileSync("samples/synthetic-blood-report.pdf")) }, { repo, maxBytes: 10 * 1024 * 1024 });
    const input = await twinInput(repo);
    const twin = buildDigitalTwin(input, ASOF);
    const ids = new Set(input.biomarkers.map((b) => b.id));
    for (const c of twin.clinicalSignals) {
      expect(ids.has(c.ref.biomarkerId)).toBe(true);
      expect(c.freshnessDays).not.toBeNull();
    }
    const ferritin = twin.clinicalSignals.find((c) => c.code === "FERRITIN")!;
    expect(ferritin).toMatchObject({ valueText: "13", rangeStatus: "below", pointCount: 2, ref: { documentName: "r.pdf" } });
    expect(twin.wearableSignals.find((w) => w.metric === "sleep_asleep")).toMatchObject({ provenance: "synthetic_seed", stale: true });
    expect(twin.profileId).toBe(DEMO_PROFILE_ID);
  });

  it("every relationship is grounded, has a basis, and points at something that exists", async () => {
    const repo = new SeedRepository();
    await generatePlan(repo, DEMO_PROFILE_ID, ASOF);
    const twin = buildDigitalTwin(await twinInput(repo), ASOF);
    expect(twin.relationships.length).toBeGreaterThan(10);
    expect(danglingRelationships(twin)).toEqual([]);
    for (const r of twin.relationships) {
      expect(["definition", "record_link", "curated_evidence", "clarity_mapping", "your_data"]).toContain(r.ground);
      expect(r.basis.length).toBeGreaterThan(10);
    }
    // Definition links: LDL is a primary cardiovascular marker.
    expect(neighbours(twin, { type: "biomarker", id: "LDL" }).some((r) => r.to.id === "cardiovascular" && r.kind === "measures" && r.ground === "definition")).toBe(true);
    // Curated-evidence links only to measured markers named in a note on that theme.
    for (const r of twin.relationships.filter((x) => x.ground === "curated_evidence")) {
      expect(EVIDENCE_NOTES.some((n) => n.biomarkers.includes(r.from.id))).toBe(true);
    }
    // The seed symptoms (afternoon energy, falling asleep) connect to the energy and sleep themes.
    const themed = twin.relationships.filter((r) => r.from.type === "symptom").map((r) => r.to.id);
    expect(themed).toEqual(expect.arrayContaining(["energy", "sleep"]));
  });

  it("organ systems carry state and missing core markers, never a score", async () => {
    const twin = buildDigitalTwin(await twinInput(new SeedRepository()), ASOF);
    const kidneys = twin.organSystems.find((s) => s.id === "kidneys")!;
    expect(kidneys.missingCore).toEqual(expect.arrayContaining(["eGFR", "Urine albumin:creatinine ratio"]));
    for (const s of twin.organSystems) expect(Object.keys(s)).not.toContain("score");
  });
});

describe("M6.4 scenarios (no predictions)", () => {
  it("separates observed data, the assumption, evidence and what isn't predicted, with no projected numbers", async () => {
    const twin = buildDigitalTwin(await twinInput(new SeedRepository()), ASOF);
    for (const def of SCENARIOS) {
      const v = exploreScenario(twin, def.id)!;
      expect(v.assumption).toMatch(/^Suppose /);
      expect(v.notPredicted).toMatch(/doesn't predict/);
      expect(v.evidence.length).toBeGreaterThan(0);
      expect(v.observed.length).toBeGreaterThan(0);
      // No projected value: nothing in the scenario text says what a number "would" become.
      expect(JSON.stringify({ a: v.assumption, w: v.watch })).not.toMatch(/would (drop|fall|rise|improve|reduce|increase|decrease) (to|by)/i);
    }
    const sleep = exploreScenario(twin, "sleep-7h")!;
    expect(sleep.observed.find((o) => o.label === "Sleep")).toMatchObject({ stale: true });
    expect(exploreScenario(twin, "nope")).toBeNull();
  });

  it("shows 'not measured yet' rather than inventing a value", async () => {
    const repo = new SeedRepository();
    await repo.deleteProfileHealthData(DEMO_PROFILE_ID);
    const twin = buildDigitalTwin(await twinInput(repo), ASOF);
    const v = exploreScenario(twin, "fibre-lunch")!;
    expect(v.observed.every((o) => o.value === "not measured yet")).toBe(true);
  });
});

describe("M6.5 food intelligence", () => {
  it("every catalogue tag is backed by an evidence note that exists, and no meal carries numbers", () => {
    const ids = new Set(EVIDENCE_NOTES.map((n) => n.id));
    for (const t of Object.values(TAG_EVIDENCE)) for (const id of t.evidenceIds) expect(ids.has(id)).toBe(true);
    for (const m of MEAL_IDEAS) expect(`${m.name} ${m.description}`).not.toMatch(/\d+\s*(kcal|calories|g\b|mg\b)/i);
  });

  it("dietary pattern, exclusions and dislikes are hard filters", () => {
    const vegan = allowedMeals(prefs({ pattern: "vegan" }));
    for (const m of vegan) expect(m.contains.some((c) => ["meat", "pork", "fish", "shellfish", "dairy", "egg", "honey"].includes(c))).toBe(false);
    expect(vegan.length).toBeGreaterThan(4);
    const noGlutenNuts = allowedMeals(prefs({ exclusions: ["gluten", "nuts", "peanuts"] }));
    for (const m of noGlutenNuts) expect(m.contains.some((c) => ["gluten", "nuts", "peanuts"].includes(c))).toBe(false);
    expect(excludedBy(MEAL_IDEAS.find((m) => m.id === "lentil-dhal")!, prefs({ dislikes: ["spinach"] }))).toMatch(/don't like spinach/);
    expect(allowedMeals(prefs({ pattern: "pescatarian" })).some((m) => m.id === "chicken-traybake")).toBe(false);
  });

  it("goals reorder ideas with evidence-backed reasons; labs only add context, never a diet", () => {
    const ranked = suggest(prefs({}), ["Understand my cholesterol"], "dinner");
    expect(ranked[0].reasons[0]).toBe("Fits your goal about cholesterol.");
    expect(ranked[0].evidenceIds.length).toBeGreaterThan(0);
    const ctx = foodContext(["Understand my cholesterol"], [{ code: "LDL", name: "LDL Cholesterol", status: "above" }, { code: "FERRITIN", name: "Ferritin", status: "below" }]);
    expect(ctx.notes.join(" ")).toMatch(/aren't a treatment/);
    expect(ctx.notes.join(" ")).toMatch(/needs a professional to find the cause/);
    expect(JSON.stringify(ranked)).not.toMatch(/lose weight|weight loss|calorie|detox|cleanse|fast(ing)? for/i);
  });

  it("alternatives, a varied 3-day plan, a shopping list without quantities, and history counts", () => {
    const p = prefs({ pattern: "vegetarian", exclusions: ["nuts"] });
    for (const a of alternatives("lentil-dhal", p)) expect(excludedBy(a, p)).toBeNull();
    const plan = mealPlan(p, ["Feel more energetic"]);
    expect(plan).toHaveLength(3);
    const dinners = plan.map((d) => d.meals.find((m) => m.slot === "dinner")!.meal!.id);
    expect(new Set(dinners).size).toBe(3);
    for (const day of plan) for (const { meal } of day.meals) if (meal) expect(excludedBy(meal, p)).toBeNull();
    const list = shoppingList(plan);
    expect(list.length).toBeGreaterThan(5);
    expect(list.every((x) => !/\d/.test(x.item))).toBe(true);
    expect(historySummary([{ id: "1", profileId: "p", eatenOn: "2026-11-28", slot: "lunch", mealId: "lentil-dhal", description: "Dhal", createdAt: "" }, { id: "2", profileId: "p", eatenOn: "2026-11-01", slot: "lunch", mealId: null, description: "Sandwich", createdAt: "" }], ASOF)).toEqual({ days: 7, logged: 1, fromIdeas: 1, own: 0 });
  });

  it("an exclusion that rules out every idea for a slot leaves it empty instead of breaking a restriction", () => {
    const strict = prefs({ pattern: "vegan", exclusions: ["gluten", "soy", "nuts", "peanuts", "sesame"] });
    const plan = mealPlan(strict, []);
    for (const day of plan) for (const { meal } of day.meals) if (meal) expect(excludedBy(meal, strict)).toBeNull();
  });
});

describe("M6.5 storage (Postgres + RLS)", () => {
  it("food preferences and meal logs persist per profile, are deleted with health data, and RLS is owner-only", async () => {
    const { client, db } = await createMigratedPglite();
    try {
      await seedDatabase(db);
      const repo = new DrizzleRepository(db);
      expect(await repo.getFoodPreferences(DEMO_PROFILE_ID)).toMatchObject({ pattern: "none", exclusions: [] });
      await repo.setFoodPreferences(DEMO_PROFILE_ID, { pattern: "vegetarian", exclusions: ["nuts"], dislikes: ["olives"] });
      expect(await repo.getFoodPreferences(DEMO_PROFILE_ID)).toMatchObject({ pattern: "vegetarian", exclusions: ["nuts"], dislikes: ["olives"] });
      await repo.addMealLog(DEMO_PROFILE_ID, { eatenOn: "2026-11-28", slot: "lunch", mealId: "lentil-dhal", description: "Red lentil dhal" });
      await repo.addMealLog(DEMO_REVIEWER_ID, { eatenOn: "2026-11-28", slot: "lunch", mealId: null, description: "OTHER PROFILE" });
      expect((await repo.listMealLogs(DEMO_PROFILE_ID)).map((m) => m.description)).toEqual(["Red lentil dhal"]);

      const userA = "11111111-1111-4111-8111-111111111111";
      await client.exec(`update profiles set auth_user_id = '${userA}' where id = '${DEMO_PROFILE_ID}'; set role authenticated; select set_config('request.jwt.claim.sub', '${userA}', false);`);
      expect((await client.query<{ n: number }>("select count(*)::int as n from meal_logs")).rows[0].n).toBe(1);
      await expect(client.query(`insert into meal_logs (profile_id, eaten_on, slot, description) values ('${DEMO_REVIEWER_ID}', '2026-11-28', 'lunch', 'x')`)).rejects.toThrow(/row-level security/);
      await client.exec("reset role;");

      await repo.deleteProfileHealthData(DEMO_PROFILE_ID);
      expect(await repo.listMealLogs(DEMO_PROFILE_ID)).toEqual([]);
      expect((await repo.getFoodPreferences(DEMO_PROFILE_ID)).pattern).toBe("none");
      expect(await repo.listMealLogs(DEMO_REVIEWER_ID)).toHaveLength(1);
    } finally {
      await client.close();
    }
  });
});

describe("M6.5 food claims stay within the evidence", () => {
  it("only goals with a curated food link reorder ideas (no energy claims)", () => {
    const ranked = suggest(prefs({}), ["Feel more energetic in the afternoons"]);
    expect(ranked.flatMap((s) => s.reasons).some((r) => /energ/i.test(r))).toBe(false);
    expect(foodContext(["Feel more energetic"], []).focus).toEqual([]);
  });
});
