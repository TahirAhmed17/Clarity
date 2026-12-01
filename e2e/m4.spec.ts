import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { getDocumentProxy } from "unpdf";

/**
 * M4 features on synthetic data: Clarity Score, WhatsApp-style mock, doctor-ready summary, mobile.
 * Set M4_SCREENSHOTS=1 to also save the screenshots to artifacts/m4/.
 */
test.describe.configure({ mode: "serial" });

const SHOTS = process.env.M4_SCREENSHOTS === "1";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  mkdirSync("artifacts/m4", { recursive: true });
  await page.screenshot({ path: `artifacts/m4/${name}.png`, fullPage });
};

/** Lets any intro animation finish so screenshots show the settled UI. */
const settle = (page: Page) =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) {
      try {
        a.finish(); // infinite animations (the breathing orb) can't finish; leave them running
      } catch {}
    }
  });

test.beforeAll(async ({ request }) => {
  expect((await request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
});

test("Clarity Score: ring, experimental label, area breakdown, flags beside it, and why-this-score", async ({ page }) => {
  await page.goto("/app");
  const card = page.getByTestId("clarity-score");
  await expect(card.getByRole("img", { name: /^Clarity Score \d{1,3} out of 100$/ })).toBeVisible();
  await expect(card.getByText("Experimental", { exact: true })).toBeVisible();
  await expect(card.getByText("Experimental overall health overview — not a diagnosis.")).toBeVisible();
  await expect(card.getByRole("list", { name: "Score by area" })).toContainText("Metabolic and heart markers");
  await expect(card.getByText(/\d of 5 areas · \d+%/)).toBeVisible();

  // Demo sprint: flagged results are no longer repeated beside the score on Home. They lead Today's
  // steps as the safety action, with value, range and source one tap away.
  await expect(card.getByRole("region", { name: "Worth checking" })).toHaveCount(0);
  const safety = page.getByTestId("today-action").first();
  await expect(safety).toContainText("Book a GP appointment");
  await safety.getByText("Based on").click();
  await expect(safety).toContainText("LDL Cholesterol");
  await expect(safety).toContainText("(< 3.0)");
  await expect(safety).toContainText(/from synthetic-history-2026-04\.pdf/);

  // Seven-day trend is labelled as recalculated, not recorded.
  await expect(card.getByText(/Recalculated today with clarity-score-0\.1-experimental/)).toBeVisible();
  await settle(page);
  await shot(page, "01-home-clarity-score");

  await card.getByText("Why this score?").click();
  await expect(card.getByText(/weighted average of the \d areas/)).toBeVisible();
  await expect(card.getByText(/Sleep and recovery · (Data too old|Not enough data|\d+)/)).toBeVisible();
  await expect(card.getByText(/Methodology clarity-score-0\.1-experimental, snapshot snap-[0-9a-f]{8}/)).toBeVisible();
  await card.getByText("Why this score?").scrollIntoViewIfNeeded();
  await shot(page, "02-score-explanation");
  await card.getByText("Last 7 days").scrollIntoViewIfNeeded();
  await shot(page, "03-score-trend");
});

test("WhatsApp-style mock: labelled, reuses the companion API, follow-up chips, error state", async ({ page }) => {
  await page.goto("/app/whatsapp");
  await expect(page.getByText("WhatsApp-style UI mock — not connected to WhatsApp.")).toBeVisible();

  const requests: string[] = [];
  page.on("request", (r) => r.method() === "POST" && requests.push(new URL(r.url()).pathname));
  await page.getByRole("button", { name: "Give me an overview of my results" }).click();
  const log = page.getByRole("log", { name: "Conversation" });
  await expect(log.locator("[data-from=clarity]").last()).toContainText("Your next move:");
  await expect(log.locator("[data-from=clarity]").last()).toContainText("Offline mock answer");
  expect(requests).toEqual(["/api/ai/respond"]); // the existing endpoint, nothing new

  // Follow-up chips now come from the answer itself.
  const chips = page.getByRole("group", { name: "Suggested follow-ups" }).or(page.locator("[aria-label='Suggested follow-ups']"));
  const followUp = chips.getByRole("button").first();
  const label = (await followUp.textContent())!;
  await followUp.click();
  await expect(log.locator("[data-from=user]").last()).toHaveText(new RegExp(label.replace(/[?.()]/g, "\\$&")));
  await expect(log.locator("[data-from=clarity]")).toHaveCount(2);
  await settle(page);
  await shot(page, "04-whatsapp-companion");

  // Same thread as Home.
  const stored = await (await page.request.get("/api/messages")).json();
  expect(stored.messages.filter((m: { role: string }) => m.role === "user")).toHaveLength(2);

  // Error state.
  await page.route("**/api/ai/respond", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "ai_unavailable", message: "The AI engine couldn't answer right now. Please try again." } }) }));
  await page.getByLabel("Message Clarity").fill("Test the error state");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "couldn't answer right now" })).toBeVisible();
});

test("doctor-ready summary: from the plan page, complete, labelled, and one printed A4 page", async ({ page }) => {
  // Standard synthetic case: latest report uploaded, a plan, and one simulated review.
  await page.goto("/app");
  await page.waitForLoadState("networkidle"); // the composer must be hydrated before a file is chosen
  await page.getByLabel("Add blood report").setInputFiles("samples/synthetic-blood-report.pdf");
  await expect(page.getByText("Read synthetic-blood-report.pdf")).toBeVisible();
  expect((await page.request.post("/api/plan")).ok()).toBeTruthy();
  expect((await page.request.post("/api/supplements")).ok()).toBeTruthy();
  const { suggestions } = await (await page.request.get("/api/supplements")).json();
  const signIn = await page.request.post("/api/doctor/session", { data: { code: "e2e-reviewer-code" } });
  expect(signIn.ok()).toBeTruthy();
  const first = suggestions[0];
  expect((await page.request.post(`/api/doctor/suggestions/${first.id}`, { data: { status: "approved", reviewerDose: "SAMPLE: 1000 IU daily" } })).ok()).toBeTruthy();

  await page.goto("/app/plan");
  await page.getByRole("link", { name: "Generate doctor-ready summary" }).click();
  await expect(page).toHaveURL(/\/app\/doctor-summary$/);
  const doc = page.locator("article.doctor-summary");
  await expect(doc).toContainText("Results outside the lab's range");
  await expect(doc).toContainText("LDL Cholesterol");
  await expect(doc).toContainText("Self-reported, not measured");
  await expect(doc).toContainText("SIMULATED in this demo");
  await expect(doc).toContainText("Approved (simulated) — dose set by reviewer: SAMPLE: 1000 IU daily");
  await expect(doc).toContainText("SYNTHETIC DEMO DATA");
  await expect(doc).toContainText("medlineplus.gov/lab-tests/");
  await shot(page, "05-doctor-summary", true);

  // Print: navigation and buttons hidden, exactly one A4 page, nothing clipped horizontally.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" }).first()).toBeHidden();
  const overflow = await doc.evaluate((el) => [...el.querySelectorAll("*")].some((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== "visible"));
  expect(overflow).toBe(false);
  await shot(page, "06-print-preview", true);
  const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  if (SHOTS) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync("artifacts/m4/06-doctor-summary.pdf", pdf);
  }
  const parsed = await getDocumentProxy(new Uint8Array(pdf));
  expect(parsed.numPages).toBe(1);
  await page.emulateMedia({ media: "screen" });
});

test("organ insights still work after M4", async ({ page }) => {
  await page.goto("/app/body");
  await page.getByRole("button", { name: /^Liver/ }).click();
  await expect(page.getByRole("heading", { name: "Liver", level: 2 }).or(page.getByRole("heading", { name: "Liver" })).first()).toBeVisible();
  // The figure is lazy (3D canvas, or the 2D map without WebGL): wait for it before the screenshot.
  await page.locator("canvas, svg[aria-label='Body map']").first().waitFor();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  await shot(page, "07-organ-intelligence");
});

test("mobile: Home, the chat mock and the summary fit a 390px screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/app", "/app/whatsapp", "/app/doctor-summary"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { scrollW, innerW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    expect(scrollW, `${path} overflows horizontally`).toBeLessThanOrEqual(innerW);
    if (path === "/app") {
      await expect(page.getByTestId("clarity-score").getByRole("img", { name: /^Clarity Score \d{1,3} out of 100$/ })).toBeVisible();
      await settle(page);
      await shot(page, "08-mobile-home");
    }
    if (path === "/app/whatsapp") await shot(page, "09-mobile-whatsapp");
  }
});
