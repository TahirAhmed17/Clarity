import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * M5 on synthetic data: preventive insights (changes, patterns, biological-age eligibility,
 * missing information) and the extended Organ Intelligence view. M5_SCREENSHOTS=1 saves to artifacts/m5/.
 */
test.describe.configure({ mode: "serial" });

const SHOTS = process.env.M5_SCREENSHOTS === "1";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  mkdirSync("artifacts/m5", { recursive: true });
  await page.screenshot({ path: `artifacts/m5/${name}.png`, fullPage });
};

test.beforeAll(async ({ request }) => {
  expect((await request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
});

test("preventive page on the starting data: honest about stale wearables and withholds biological age", async ({ page }) => {
  await page.goto("/app/preventive");
  await expect(page.getByRole("heading", { name: "Preventive insights", level: 1 })).toBeVisible();
  await expect(page.getByText(/Nothing has changed enough to highlight/)).toBeVisible();
  await expect(page.getByText("Data too old").first()).toBeVisible();
  await expect(page.getByText("No biological age shown")).toBeVisible();
  await expect(page.getByText(/Missing \d of 9 required markers/)).toBeVisible();
  await expect(page.getByText(/not evidence that one causes the other|No clear pattern|Not enough matching days/).first()).toBeVisible();
  // Never a biological-age number anywhere on the page.
  await expect(page.getByText(/biological age (is|of) \d/i)).toHaveCount(0);
});

test("after a new report: crossed ranges lead, patterns are association-only, evidence is kept separate", async ({ page }) => {
  await page.goto("/app");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Add blood report").setInputFiles("samples/synthetic-blood-report.pdf");
  await expect(page.getByText("Read synthetic-blood-report.pdf")).toBeVisible();

  await page.goto("/app/preventive");
  const top = page.getByRole("region", { name: "Worth your attention" });
  await expect(top.getByText("Across the lab's range").first()).toBeVisible();
  await expect(top.getByText(/Ferritin: 13 ug\/L/)).toBeVisible();
  expect(await top.getByRole("listitem").count()).toBeLessThanOrEqual(5);

  const patterns = page.getByRole("region", { name: "Patterns in your data" });
  await expect(patterns.getByRole("listitem").filter({ hasText: /and/ })).not.toHaveCount(0);
  await expect(patterns.getByText("Published guidance on this topic (not about your data)").first()).toBeVisible();
  const text = (await patterns.innerText()).replaceAll("not evidence that one causes the other", "");
  expect(text).not.toMatch(/\b(caus(e|es|ed|ing)|leads? to|results? in|due to|because of)\b/i);

  await page.getByText("What the method needs, and what Clarity has").click();
  await expect(page.getByRole("cell", { name: "Albumin" })).toBeVisible();
  await expect(page.getByText(/Phenotypic Age \(Levine et al\. 2018\)/)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "01-preventive-insights");
  await shot(page, "02-preventive-full", true);
});

test("organ intelligence: completeness, change classification with its yardstick, history, and limits", async ({ page }) => {
  await page.goto("/app/body");
  await page.getByRole("button", { name: /^Liver/ }).click();
  await expect(page.getByText("Core markers measured")).toBeVisible();
  await expect(page.getByText(/\d+ of \d+/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "What this can't tell you" })).toBeVisible();
  const ferritin = page.locator("details").filter({ hasText: "Ferritin" }).first();
  await ferritin.locator("summary").click();
  await expect(ferritin.getByText("Moved across the lab's range.")).toBeVisible();
  await expect(ferritin.getByText(/How it's judged/)).toBeVisible();
  await expect(ferritin.getByRole("img", { name: /Ferritin history/ })).toBeVisible();
  await ferritin.scrollIntoViewIfNeeded();
  await shot(page, "03-organ-intelligence-detail");
});

test("mobile: the preventive page fits a 390px screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/preventive");
  await page.waitForLoadState("networkidle");
  const { scrollW, innerW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
  expect(scrollW).toBeLessThanOrEqual(innerW);
  await shot(page, "04-mobile-preventive");
});
