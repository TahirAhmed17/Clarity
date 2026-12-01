import { expect, type Page } from "@playwright/test";

/** Helpers for the real-auth specs. Mail comes from the isolated stack's local mail catcher only. */
const MAIL = () => {
  const url = process.env.E2E_MAIL_URL;
  if (!url || !/^http:\/\/(127\.0\.0\.1|localhost):58\d{3}/.test(url)) throw new Error("E2E_MAIL_URL must point at the isolated test stack.");
  return url;
};

export const PASSWORD = "e2e-Strong-pass-2026";
export const runId = Date.now().toString(36);
export const emailFor = (who: string) => `${who}-${runId}@clarity-e2e.test`;

/** Waits for the newest message to `email` whose subject matches, and returns the first app/auth link in it. */
export async function linkFromEmail(email: string, subject: RegExp): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const list = await fetch(`${MAIL()}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`).then((r) => r.json());
    const msg = (list.messages ?? []).find((m: { Subject: string }) => subject.test(m.Subject));
    if (msg) {
      const full = await fetch(`${MAIL()}/api/v1/message/${msg.ID}`).then((r) => r.json());
      const body: string = full.HTML || full.Text || "";
      const href = body.match(/href="([^"]+)"/)?.[1] ?? body.match(/https?:\/\/\S+/)?.[0];
      if (!href) throw new Error("No link in the email.");
      return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No "${subject}" email arrived for the test user.`);
}

export async function signUp(page: Page, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText(/check your inbox/i);
  const link = await linkFromEmail(email, /confirm/i);
  await page.goto(link); // Supabase verifies, then redirects to /auth/callback?code=… on the app
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in\?signed_out=1/);
}
