import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * M7 on synthetic data: risk and research page (tools not calculated, with reasons; supported
 * factors; organ age withheld; biological age without invented history) and adjustable scenarios.
 * M7_SCREENSHOTS=1 saves to artifacts/m7/.
 */
test.describe.configure({ mode: "serial" });

const SHOTS = process.env.M7_SCREENSHOTS === "1";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  mkdirSync("artifacts/m7", { recursive: true });
  await page.screenshot({ path: `artifacts/m7/${name}.png`, fullPage });
};

test.beforeAll(async ({ request }) => {
  expect((await request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
  const upload = await request.post("/api/ingest/report", {
    multipart: { file: { name: "synthetic-blood-report.pdf", mimeType: "application/pdf", buffer: readFileSync("samples/synthetic-blood-report.pdf") } },
  });
  expect(upload.status()).toBe(201);
});

test("risk and research: professional guidance first, tools not calculated with reasons, factors shown instead", async ({ page }) => {
  // The old /app/risk address redirects to the merged Preventive page.
  await page.goto("/app/risk");
  await expect(page).toHaveURL(/\/app\/preventive/);
  await expect(page.getByRole("heading", { name: "Validated risk tools" })).toBeVisible();
  await expect(page.getByText(/a GP can also calculate a validated heart and circulation risk score with you/)).toBeVisible();

  for (const id of ["qrisk3", "score2", "score2-op"]) {
    const card = page.locator(`[data-tool='${id}']`);
    await expect(card.getByText("Validated tool")).toBeVisible();
    await expect(card.getByText("Not calculated")).toBeVisible();
  }
  await expect(page.locator("[data-tool='qrisk3']").getByText("Licence doesn't permit use")).toBeVisible();
  await expect(page.locator("[data-tool='score2']").getByText(/Age 30 is outside the population it was built for \(40–69\)/)).toBeVisible();
  // No risk percentage anywhere.
  await expect(page.getByRole("main")).not.toContainText(/\d+(\.\d+)?\s*%\s*(risk|chance|10-year)/i);

  const factors = page.getByRole("region", { name: "Risk factors Clarity can see" });
  await expect(factors.getByText("LDL Cholesterol")).toBeVisible();
  await expect(factors.getByText("Systolic blood pressure")).toBeVisible();

  await expect(page.getByTestId("organ-age").getByText("Organ age not available")).toBeVisible();
  await expect(page.getByTestId("organ-age")).toContainText("4,979 plasma proteins");
  await expect(page.getByText(/there's no history because none was ever made/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Worth your attention" }).getByText(/Ferritin|ALT/).first()).toBeVisible();
  await shot(page, "01-risk-and-research");
  await shot(page, "02-risk-full", true);
});

test("scenarios: changing the assumption updates its size, with uncertainty and no outcome prediction", async ({ page }) => {
  await page.goto("/app/body");
  await page.getByRole("button", { name: "Sleeping longer on most nights" }).click();
  const scenario = page.getByTestId("scenario");
  await expect(scenario.getByText(/Suppose you averaged 7 hours/)).toBeVisible();
  await page.getByRole("group", { name: "Assumption: Hours a night" }).getByRole("button", { name: "8 h" }).click();
  await expect(scenario.getByText(/Suppose you averaged 8 hours/)).toBeVisible();
  await expect(scenario.getByText(/Size of the change:/)).toBeVisible();
  await expect(scenario.getByText(/too old to describe the present/).first()).toBeVisible();
  await expect(scenario.getByText("Why it's uncertain")).toBeVisible();
  await expect(scenario.getByText(/Association, not cause:/)).toBeVisible();
  await scenario.getByText("Records used").click();
  await expect(scenario.getByText(/days of sleep up to 2026-10-20 \(synthetic demo data\)/)).toBeVisible();
  await expect(scenario).not.toContainText(/would (drop|fall|rise|improve|reduce|increase|decrease|lower) (to|by)/i);
  await scenario.scrollIntoViewIfNeeded();
  await shot(page, "03-scenario-adjustable");
});

test("mobile: risk and research fits a 390px screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/preventive");
  await page.waitForLoadState("networkidle");
  const { scrollW, innerW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
  expect(scrollW).toBeLessThanOrEqual(innerW);
  await shot(page, "04-mobile-risk");
});
