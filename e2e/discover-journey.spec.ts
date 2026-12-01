import { expect, test, type Page } from "@playwright/test";
import { PRODUCTS } from "../src/data/discover/products";

/**
 * The final demo walkthrough, in order, in offline seed mode with synthetic data:
 * upload → Today's 3 → Results → doctor summary → Discover (Products → Experiences), ending in Discover.
 */
test.describe.configure({ mode: "serial" });

async function waitForComposer(page: Page) {
  await page.waitForLoadState("networkidle");
  const ask = page.getByLabel("Ask Clarity");
  await expect(async () => {
    await ask.fill("x");
    await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await ask.fill("");
}

test("demo walkthrough: upload → Today's 3 → Results → doctor summary → Discover", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    // External product images may be unavailable offline; that's handled with a brand-name fallback.
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Upload the existing synthetic report.
  expect((await page.request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
  await page.goto("/app");
  await waitForComposer(page);
  await page.getByLabel("Add blood report").setInputFiles("samples/synthetic-blood-report.pdf");
  await expect(page.getByText("Read synthetic-blood-report.pdf")).toBeVisible();
  await expect(page.getByTestId("personal-details")).toBeVisible();

  // 2. Today's 3.
  await page.goto("/app");
  const today = page.getByTestId("todays-three");
  await expect(today).toBeVisible();
  const n = await today.getByTestId("today-action").count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);

  // 3. Results.
  await today.getByRole("link", { name: "See all your results" }).click();
  await expect(page.getByRole("heading", { name: "Your results" })).toBeVisible();
  await expect(page.getByTestId("about-you")).toContainText("Not added"); // unknown values are shown as unknown

  // 4. Doctor summary (nothing is sent).
  await page.getByRole("link", { name: "Doctor-ready summary" }).click();
  await expect(page.getByRole("heading", { name: "Doctor-ready summary" })).toBeVisible();
  await expect(page.locator(".doctor-summary")).toBeVisible();

  // 5. Discover → Products: search and filters together, empty state, detail, verified link.
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/discover/);
  const discover = page.getByTestId("discover");
  await expect(discover.getByRole("tab", { name: "Products" })).toHaveAttribute("aria-selected", "true");
  await expect(discover.getByTestId("product-card")).toHaveCount(PRODUCTS.length);

  const search = discover.getByLabel("Search");
  await search.fill("creatine");
  await expect(discover.getByTestId("product-card")).toHaveCount(2);
  await discover.getByRole("button", { name: "Creatine", exact: true }).click();
  await expect(search).toHaveValue("creatine"); // the filter doesn't clear the search
  await expect(discover.getByTestId("product-card")).toHaveCount(2);
  await discover.getByRole("button", { name: "Healthy snacks", exact: true }).click();
  await expect(discover.getByTestId("discover-empty")).toBeVisible();
  await discover.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(search).toHaveValue("");
  await expect(discover.getByTestId("product-card")).toHaveCount(PRODUCTS.length);

  const mb = PRODUCTS.find((p) => p.id === "muscleblaze-creamp")!;
  await discover.getByRole("button", { name: `Details: ${mb.name}` }).click();
  const detail = page.getByTestId("product-detail");
  await expect(detail).toBeVisible();
  await expect(detail.getByRole("heading", { name: mb.name })).toBeVisible();
  const view = detail.getByTestId("view-product");
  await expect(view).toHaveText("View product");
  await expect(view).toHaveAttribute("href", mb.url);
  await expect(view).toHaveAttribute("target", "_blank");
  await detail.getByRole("button", { name: "Close" }).click();
  await expect(detail).toBeHidden();

  // Every card links to its own verified product page, with the catalogue's verified image.
  for (const p of PRODUCTS) {
    const card = discover.getByTestId("product-card").filter({ hasText: p.name });
    await expect(card.getByRole("link", { name: "View product" })).toHaveAttribute("href", p.url);
  }
  expect(await discover.getByText(/₹|\$|rating|reviews|% off|add to cart|checkout/i).count()).toBe(0);

  const herbal = discover.getByTestId("herbal-shelf");
  await expect(herbal).toContainText("Educational only");
  await expect(herbal.getByTestId("herbal-card")).toHaveCount(2);
  await expect(herbal.getByRole("link", { name: "Prepare a question for my doctor" }).first()).toHaveAttribute("href", /\/app\/doctor-summary\?question=/);

  // 6. Experiences, without leaving Discover.
  await discover.getByRole("tab", { name: "Experiences" }).click();
  await expect(page).toHaveURL(/\/app\/discover\?mode=experiences$/);
  const first = discover.getByTestId("experience-card").first();
  await expect(first.getByText("Sample listing")).toBeVisible();
  await first.getByRole("button", { name: "Why this was suggested" }).click();
  const why = first.getByTestId("why-suggested");
  await expect(why).toContainText("What matched");
  await expect(why).toContainText("Browsing activity: not used.");
  await expect(why).toContainText("Location: not used.");
  await expect(why).toContainText("synthetic");
  await first.getByRole("button", { name: "Sample booking action — not live" }).click();
  await expect(first.getByText("Sample request recorded. No reservation was made.")).toBeVisible();

  // 7. The demo ends in Discover.
  await expect(page).toHaveURL(/\/app\/discover/);
  expect(errors).toEqual([]);
});

test("Food planner and the companion are unchanged and still reachable", async ({ page }) => {
  await page.goto("/app/food");
  await expect(page.getByRole("heading", { name: "Food", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your preferences" })).toBeVisible();
  await page.goto("/app");
  await expect(page.getByLabel("Ask Clarity")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Chat (mock)" })).toBeVisible();
});

test("mobile: Discover fits a phone screen in both modes, with the bottom navigation intact", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const mode of ["products", "experiences"]) {
    await page.goto(`/app/discover?mode=${mode}`);
    await expect(page.getByTestId("discover")).toBeVisible();
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw, `${mode}: no horizontal overflow`).toBeLessThanOrEqual(cw);
  }
  await expect(page.getByRole("navigation", { name: "Main" }).last()).toBeVisible();
  expect((await page.request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBeTruthy();
});
