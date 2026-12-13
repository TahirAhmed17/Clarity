import { expect, test } from "@playwright/test";

/** Every page is reachable on desktop and on a phone, and merged pages' old addresses still work. */

const PAGES = ["Home", "Results", "Body", "Plan", "Preventive", "Food", "Discover", "Timeline", "Profile", "Telegram", "Chat (mock)"];

test("desktop: grouped sidebar reaches every page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/app");
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  for (const group of ["Your health", "Go further", "Your records", "Demos"]) await expect(nav.getByText(group, { exact: true })).toBeVisible();
  for (const name of PAGES) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Food", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/food$/);
  await expect(nav.getByRole("link", { name: "Food", exact: true })).toHaveAttribute("aria-current", "page");
});

test("phone: four tabs plus a More sheet that reaches every other page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app");
  const bar = page.getByRole("navigation", { name: "Main" }).last();
  for (const name of ["Home", "Results", "Body", "Plan"]) await expect(bar.getByRole("link", { name, exact: true })).toBeVisible();
  const more = bar.getByRole("button", { name: "More" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  const sheet = page.getByRole("navigation", { name: "More pages" });
  for (const name of ["Preventive", "Food", "Discover", "Timeline", "Profile", "Telegram", "Chat (mock)"]) await expect(sheet.getByRole("link", { name, exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await more.click();
  await sheet.getByRole("link", { name: "Timeline", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/timeline$/);
  await expect(page.getByRole("navigation", { name: "More pages" })).toBeHidden();
  await expect(bar.getByRole("button", { name: "More" })).toHaveClass(/text-teal-ink/); // More marks the current page's group
});

test("merged pages: old addresses redirect", async ({ page }) => {
  await page.goto("/app/twin");
  await expect(page).toHaveURL(/\/app\/body$/);
  await page.goto("/app/risk");
  await expect(page).toHaveURL(/\/app\/preventive/);
});
