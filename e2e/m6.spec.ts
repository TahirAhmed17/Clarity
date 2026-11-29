import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * M6 on synthetic data: the digital twin (3D and 2D fallback, grounded links, scenarios without
 * predictions) and food intelligence (hard dietary filters, evidence, plan, meal history).
 * M6_SCREENSHOTS=1 saves to artifacts/m6/.
 */
test.describe.configure({ mode: "serial" });

const SHOTS = process.env.M6_SCREENSHOTS === "1";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  mkdirSync("artifacts/m6", { recursive: true });
  await page.screenshot({ path: `artifacts/m6/${name}.png`, fullPage });
};

test.beforeAll(async ({ request }) => {
  // Setup through the same APIs the app uses (the request fixture carries the baseURL).
  expect((await request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
  const upload = await request.post("/api/ingest/report", {
    multipart: { file: { name: "synthetic-blood-report.pdf", mimeType: "application/pdf", buffer: readFileSync("samples/synthetic-blood-report.pdf") } },
  });
  expect(upload.status()).toBe(201);
  expect((await request.post("/api/plan")).ok()).toBeTruthy();
});

test("digital twin (on Body): grounded links per system, whole-body signals, and a scenario with no prediction", async ({ page }) => {
  // The old /app/twin address still works: it redirects to the merged Body page.
  await page.goto("/app/twin");
  await expect(page).toHaveURL(/\/app\/body$/);
  await expect(page.getByRole("heading", { name: "Your body, system by system", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /^Liver/ }).click();
  await expect(page.locator("#system-title")).toHaveText("Liver");
  const links = page.getByRole("heading", { name: "How it connects to you" }).locator("..");
  await expect(links.getByText("Curated evidence").first()).toBeVisible();
  await expect(links.getByText(/What you described mentions energy|Your goal mentions energy/).first()).toBeVisible();
  await expect(page.getByText("Data too old").first()).toBeVisible();

  await page.getByRole("button", { name: "Brisk walks on weekdays" }).click();
  const scenario = page.getByTestId("scenario");
  await expect(scenario.getByText("Assumption (hypothetical)")).toBeVisible();
  await expect(scenario.getByText(/^Suppose you added a 20-minute brisk walk/)).toBeVisible();
  await expect(scenario.getByText("Published evidence (general, not about you)")).toBeVisible();
  await expect(scenario.getByText(/doesn't predict how your numbers would change/)).toBeVisible();
  await expect(scenario).not.toContainText(/would (drop|fall|rise|improve|reduce|increase|decrease) (to|by)/i);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "01-digital-twin");
  await scenario.scrollIntoViewIfNeeded();
  await shot(page, "02-twin-scenario");
});

test("digital twin: the 2D fallback shows the same systems and stays usable without WebGL", async ({ page }) => {
  await page.goto("/app/body");
  await page.evaluate(() => localStorage.setItem("clarity:display-preferences", JSON.stringify({ reduceMotion: false, visuals3d: false })));
  await page.reload();
  await expect(page.locator("svg[aria-label='Body map']")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: /^Kidneys/ }).click();
  await expect(page.locator("#system-title")).toHaveText("Kidneys");
  await expect(page.getByText(/Urine albumin:creatinine ratio/).first()).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("clarity:display-preferences"));
});

test("food: hard dietary filters, evidence-backed reasons, plan and shopping list, meal history", async ({ page }) => {
  await page.goto("/app/food");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("SAMPLE ideas by Clarity, not a dietitian")).toBeVisible();
  await expect(page.getByText(/aren't a treatment/)).toBeVisible();

  await page.getByLabel("Vegan").check();
  await page.getByLabel("Gluten").check();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Saved. Suggestions updated.")).toBeVisible();
  await page.reload();
  const ideas = await page.locator("[data-meal]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.meal));
  expect(ideas.length).toBeGreaterThan(0);
  for (const banned of ["chicken-traybake", "baked-mackerel", "salmon-quinoa-salad", "porridge-berries-flax", "toast-beans-tomatoes", "yoghurt-walnuts-fruit", "spinach-omelette", "lentil-veg-soup", "wholewheat-pasta-beans"]) {
    expect(ideas).not.toContain(banned);
  }
  // No numbers about nutrition anywhere on the ideas.
  await expect(page.getByRole("region", { name: "Meal ideas" })).not.toContainText(/\d+\s*(kcal|calories)/i);
  await page.locator("[data-meal]").first().locator("summary", { hasText: "Sources" }).click();
  await expect(page.locator("[data-meal]").first().getByRole("link").first()).toBeVisible();

  await page.getByText(/Shopping list for these 3 days/).click();
  await expect(page.getByText(/No quantities/)).toBeVisible();

  await page.locator("[data-meal='lentil-dhal']").getByRole("button", { name: "I had this today" }).click();
  await expect(page.getByText(/1 meal logged in the last 7 days \(1 from Clarity's ideas, 0 your own\)/)).toBeVisible();
  await page.getByLabel("What you ate").fill("Vegetable soup and an apple");
  await page.getByRole("button", { name: "Log meal" }).click();
  await expect(page.getByText(/2 meals logged in the last 7 days \(1 from Clarity's ideas, 1 your own\)/)).toBeVisible();

  const future = await page.request.post("/api/food/meals", { data: { eatenOn: "2999-01-01", slot: "lunch", description: "x" } });
  expect(future.status()).toBe(400);
  const unknown = await page.request.post("/api/food/meals", { data: { eatenOn: "2026-11-01", slot: "lunch", mealId: "not-a-meal" } });
  expect(unknown.status()).toBe(400);
  const exported = await (await page.request.get("/api/profile/data")).json();
  expect(exported.meals).toHaveLength(2);
  expect(exported.foodPreferences).toMatchObject({ pattern: "vegan", exclusions: ["gluten"] });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "03-food");
  await shot(page, "04-food-full", true);
});

test("mobile: the twin and food pages fit a 390px screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/app/body", "/app/food"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { scrollW, innerW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    expect(scrollW, `${path} overflows`).toBeLessThanOrEqual(innerW);
  }
  await shot(page, "05-mobile-food");
});
