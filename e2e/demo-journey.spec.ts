import { expect, test, type Page } from "@playwright/test";

/**
 * Demo sprint walkthrough (seed mode, synthetic fixtures only):
 * upload → confirm personal details → BMI → Today's 3 → Results → doctor summary → medication handoff.
 */
test.describe.configure({ mode: "serial" });

/** The composer is hydrated once typing enables the Ask button. */
async function waitForComposer(page: Page) {
  await page.waitForLoadState("networkidle");
  const ask = page.getByLabel("Ask Clarity");
  await expect(async () => {
    await ask.fill("x");
    await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await ask.fill("");
}

async function resetAndUpload(page: Page, fixture: string) {
  expect((await page.request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
  await page.goto("/app");
  await waitForComposer(page);
  await page.getByLabel("Add blood report").setInputFiles(`samples/demo/${fixture}`);
  await expect(page.getByText(`Read ${fixture}`)).toBeVisible();
  return page.getByTestId("personal-details");
}

test("fixture A (adult): details confirmed, BMI, Today's 3, Results, doctor summary", async ({ page }) => {
  const review = await resetAndUpload(page, "synthetic-fixture-a-adult.pdf");
  await expect(review.getByText("Let's confirm a few details before personalising your results.")).toBeVisible();
  await expect(review.getByLabel(/^Age/)).toHaveValue("34");
  await expect(review.getByLabel(/^Height/)).toHaveValue("165");
  await expect(review.getByLabel(/^Weight/)).toHaveValue("74");
  await expect(review.getByText('From your report: “Weight: 74 kg”')).toBeVisible();
  await review.getByRole("button", { name: "Confirm details" }).click();
  await expect(page.getByTestId("personal-details-saved").getByTestId("bmi")).toContainText("BMI 27.2 · Overweight (adult range)");

  // The existing synthetic Apple Health export, for activity context.
  await page.getByLabel("Add Apple Health export").setInputFiles("samples/synthetic-apple-health-export.xml");
  await expect(page.getByText(/Imported \d+ daily wearable values/)).toBeVisible();

  // Home: Today's steps, safety first, each with a reason and its data.
  await page.goto("/app");
  const today = page.getByTestId("todays-three");
  await expect(today).toBeVisible();
  const actions = today.getByTestId("today-action");
  const count = await actions.count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(3);
  await expect(actions.first()).toContainText("Book a GP appointment");
  await expect(actions.first().getByRole("link", { name: "Prepare for the appointment" })).toHaveAttribute("href", "/app/doctor-summary");
  for (let i = 0; i < count; i++) {
    const a = actions.nth(i);
    await a.getByText("Based on").click();
    await expect(a.locator("details li").first()).toBeVisible();
  }
  await expect(today).toContainText("LDL Cholesterol");
  await expect(today).toContainText("BMI (calculated)");
  // Home no longer repeats the flagged-results panel (it lives in Results and in the safety step).
  await expect(page.getByText("Worth checking")).toHaveCount(0);

  // Results: one place for the detail.
  await today.getByRole("link", { name: "See all your results" }).click();
  await expect(page.getByRole("heading", { name: "Your results" })).toBeVisible();
  const about = page.getByTestId("about-you");
  await expect(about).toContainText("34 years");
  await expect(about).toContainText("165 cm");
  await expect(about).toContainText("74 kg");
  await expect(about).toContainText("From synthetic-fixture-a-adult.pdf, 2026-11-20");
  await expect(about).toContainText("Calculated, not read from a report");
  await expect(page.getByText("< 3.0 Optimal").first()).toBeVisible();

  // Doctor summary from the same data.
  await page.getByRole("link", { name: "Doctor-ready summary" }).click();
  await expect(page.getByTestId("doctor-body")).toContainText("BMI 27.2 (calculated; adult range overweight)");
  await expect(page.locator(".doctor-summary")).toContainText("LDL Cholesterol");
});

test("a medication or dose question gets the doctor handoff, not advice", async ({ page }) => {
  await page.goto("/app");
  await waitForComposer(page);
  await page.getByLabel("Ask Clarity").fill("Should I increase my dose?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const cta = page.getByTestId("doctor-handoff").last();
  await expect(cta).toHaveText("Prepare a question for my doctor");
  await expect(page.getByText(/can't recommend starting, stopping, combining or changing the dose/).last()).toBeVisible();
  await cta.click();
  await expect(page).toHaveURL(/\/app\/doctor-summary\?question=/);
  await expect(page.getByTestId("doctor-question")).toContainText("Should I increase my dose?");
});

test("fixture B (15-year-old): BMI number only, no adult category", async ({ page }) => {
  const review = await resetAndUpload(page, "synthetic-fixture-b-teen.pdf");
  await expect(review.getByLabel(/^Age/)).toHaveValue("15");
  await review.getByRole("button", { name: "Confirm details" }).click();
  const bmi = page.getByTestId("personal-details-saved").getByTestId("bmi");
  await expect(bmi).toContainText("BMI 19.5");
  await expect(bmi).toContainText("Age-appropriate interpretation is not available in this demo.");
  await expect(bmi).not.toContainText(/adult range|Overweight|Underweight|Healthy weight|Obesity|percentile/);
});

test("fixture C (no weight): asks only for the weight; BMI explains why it's unavailable", async ({ page }) => {
  const review = await resetAndUpload(page, "synthetic-fixture-c-missing.pdf");
  await expect(review.getByText("Weight isn't on your report.", { exact: false })).toBeVisible();
  await expect(review.getByLabel(/^Weight/)).toHaveValue("");
  await expect(review.getByText(/Missing\. Needed with height for BMI\./)).toBeVisible();
  await review.getByRole("button", { name: "Confirm details" }).click();
  await expect(page.getByTestId("personal-details-saved").getByTestId("bmi")).toContainText("BMI not calculated. BMI needs your age, height and weight. To calculate it, add your weight.");
  await page.goto("/app");
  await expect(page.getByTestId("todays-three")).toBeVisible(); // the rest of the journey still works
  await page.goto("/app/insights");
  await expect(page.getByTestId("about-you")).toContainText("Not added");
  expect((await page.request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
});
