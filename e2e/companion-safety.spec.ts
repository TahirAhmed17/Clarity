import { expect, test } from "@playwright/test";

/** Safety rules, language limits and the Telegram page in the offline demo (no Gemini, no bot token). */

test.beforeEach(async ({ request }) => {
  expect((await request.post("/api/demo/reset", { data: { confirm: "RESET" } })).ok()).toBe(true);
});

test("a supplement-dose question becomes a doctor question", async ({ page }) => {
  await page.goto("/app");
  await page.getByLabel("Ask Clarity").fill("How many IU of vitamin D should I take each day?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByTestId("doctor-handoff").click();
  await expect(page.getByTestId("doctor-question")).toContainText("How many IU of vitamin D");
});

test("a possible emergency gets the emergency number and nothing else", async ({ page }) => {
  await page.goto("/app");
  await page.getByLabel("Ask Clarity").fill("I have crushing chest pain");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Get emergency help now" })).toBeVisible();
  await expect(page.getByText(/call 112/).first()).toBeVisible();
  await expect(page.getByTestId("doctor-handoff")).toHaveCount(0);
});

test("offline, photo and voice are hidden and other languages are refused safely", async ({ page, request }) => {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Ask", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Speak", exact: true })).toHaveCount(0);
  const r = await request.post("/api/ai/respond", { data: { question: "मेरे सीने में दर्द है" } });
  expect(r.status()).toBe(422);
  expect((await r.json()).error.message).toContain("112");
  const photo = await request.post("/api/ingest/report", { multipart: { file: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]) } } });
  expect((await photo.json()).error.code).toBe("photo_reading_unavailable");
});

test("the Telegram page says how to turn the bot on", async ({ page, request }) => {
  await page.goto("/app/telegram");
  await expect(page.getByText("The Telegram bot isn't running")).toBeVisible();
  expect((await request.post("/api/telegram/link")).status()).toBe(503);
});
