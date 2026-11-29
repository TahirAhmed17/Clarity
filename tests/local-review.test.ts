import { afterEach, describe, expect, it } from "vitest";
import { buildSeedDataset, DEMO_PROFILE_ID, seedWearableDays, seedWearableEndDay } from "@/data/synthetic/dataset";
import { SeedRepository } from "@/server/data/seed-repository";
import { buildTimeline } from "@/server/timeline/service";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("synthetic demo wearables are anchored to yesterday (tests pin them)", () => {
  it("defaults to yesterday and 28 days when not pinned", () => {
    delete process.env.SEED_ANCHOR_DATE;
    delete process.env.SEED_WEARABLE_DAYS;
    expect(seedWearableEndDay(new Date("2026-12-05T10:00:00Z"))).toBe("2026-12-04");
    expect(seedWearableDays()).toBe(28);
    const days = [...new Set(buildSeedDataset().wearableMetrics.map((w) => w.day))].sort();
    expect(days).toHaveLength(28);
    expect(days.at(-1)).toBe(seedWearableEndDay());
  });

  it("honours the pin used by the test suites", () => {
    process.env.SEED_ANCHOR_DATE = "2026-10-20";
    process.env.SEED_WEARABLE_DAYS = "14";
    const days = [...new Set(buildSeedDataset().wearableMetrics.map((w) => w.day))].sort();
    expect([days[0], days.at(-1), days.length]).toEqual(["2026-10-07", "2026-10-20", 14]);
  });
});

describe("timeline includes value corrections and logged meals", () => {
  it("shows the original and corrected value, and meals, as things the person did", async () => {
    const repo = new SeedRepository();
    const ferritin = (await repo.listBiomarkers(DEMO_PROFILE_ID)).find((b) => b.code === "FERRITIN")!;
    await repo.correctBiomarker(DEMO_PROFILE_ID, ferritin.id, { valueText: "26", unitAsReported: "ug/L", refText: "15 - 150" });
    await repo.addMealLog(DEMO_PROFILE_ID, { eatenOn: "2026-11-28", slot: "dinner", mealId: "lentil-dhal", description: "Red lentil dhal with spinach and brown rice" });
    const items = await buildTimeline(repo, DEMO_PROFILE_ID);
    expect(items.find((i) => i.kind === "correction")).toMatchObject({ title: "Value corrected: Ferritin", detail: expect.stringMatching(/^24 ug\/L → 26 ug\/L/), provenance: "user_provided" });
    expect(items.find((i) => i.kind === "meal")).toMatchObject({ title: "Meal logged", detail: "Red lentil dhal with spinach and brown rice (dinner, 2026-11-28)", provenance: "user_provided" });
  });
});
