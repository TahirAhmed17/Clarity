import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { emailFor, linkFromEmail, PASSWORD, signIn, signOut, signUp } from "./helpers";

/**
 * Phase 1 real-auth journeys against the isolated Supabase stack (see playwright.auth.config.ts).
 * Runs in order: later tests reuse the accounts created earlier.
 */
test.describe.configure({ mode: "serial" });

const alice = emailFor("alice");
const bea = emailFor("bea");
const NEW_PASSWORD = "e2e-Newer-pass-2026";

test("signed-out visitors are sent to sign-in, and member APIs refuse them", async ({ page, request }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await page.goto("/app/profile");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp%2Fprofile$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fonboarding$/);

  for (const path of ["/api/profile/data", "/api/plan", "/api/messages"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
  expect((await request.patch("/api/profile", { data: { displayName: "x" } })).status()).toBe(401);
  expect((await request.post("/api/demo/reset")).status()).toBe(401);
  expect((await request.get("/api/health")).status()).toBe(200);
});

test("a new user signs up, confirms by email, completes onboarding and lands on Home", async ({ page }) => {
  await signUp(page, alice);
  await expect(page).toHaveURL(/\/onboarding$/);
  const ob = page.getByTestId("onboarding");
  await expect(ob.getByText("Step 1 of 6")).toBeVisible();
  await ob.getByRole("button", { name: "Get started" }).click();

  await expect(page.getByRole("heading", { name: "About you" })).toBeFocused();
  await page.getByLabel("What should Clarity call you?").fill("Alice Tester");
  await page.getByLabel(/Year of birth/).fill("1988");
  await page.getByLabel(/Sex recorded at birth/).selectOption("female");
  await ob.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("button", { name: "Sleep more consistently" }).click();
  await page.getByLabel(/Your usual sleep/).fill("Usually 23:30 to 07:00");
  await ob.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What you can add" })).toBeVisible();
  await ob.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your data, and what to expect" })).toBeVisible();
  await ob.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "You're all set, Alice." })).toBeVisible();
  await ob.getByRole("button", { name: "Go to Clarity" }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText(alice)).toBeVisible(); // header shows the signed-in account
  await expect(page.getByText(/^Good (morning|afternoon|evening), Alice\.$/)).toBeVisible(); // Home renders for an empty account
  await page.screenshot({ path: "test-results/auth-new-user-home.png", fullPage: true }); // empty-state review (gitignored)

  // The session survives a reload, and onboarding is not shown again.
  await page.reload();
  await expect(page).toHaveURL(/\/app$/);

  const exported = await page.request.get("/api/profile/data");
  expect(exported.status()).toBe(200);
  const data = await exported.json();
  expect(data.profile).toMatchObject({ displayName: "Alice Tester", birthYear: 1988, sexAtBirth: "female" });
  expect(data.profile.goals).toContain("Sleep more consistently");
  expect(data.documents).toHaveLength(0); // a brand-new account starts empty: no demo data
  expect(data.biomarkers).toHaveLength(0);

  await page.goto("/app/profile");
  await expect(page.getByText("Alice Tester").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Finish setting up" })).toHaveCount(0);
});

test("signing out ends the session", async ({ page }) => {
  await signIn(page, alice);
  await expect(page).toHaveURL(/\/app$/);
  await signOut(page);
  await expect(page.getByRole("status")).toContainText("You've signed out.");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp$/);
  expect((await page.request.get("/api/profile/data")).status()).toBe(401);
});

test("a returning user goes straight to Home; a wrong password gets a generic message", async ({ page }) => {
  await signIn(page, alice, "not-the-right-password");
  await expect(page.locator("p[role=alert]")).toContainText("don't match an account");
  await expect(page).toHaveURL(/\/sign-in/);

  await signIn(page, alice);
  await expect(page).toHaveURL(/\/app$/);
  // Signed-in users are sent away from the auth pages.
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/app$/);
});

test("a sign-in `next` is honoured only for Clarity's own pages", async ({ page }) => {
  const evil = await page.request.post("/api/auth/sign-in", { data: { email: alice, password: PASSWORD, next: "https://evil.example/steal" } });
  expect(evil.status()).toBe(200);
  expect((await evil.json()).redirectTo).toBe("/app");
  const own = await page.request.post("/api/auth/sign-in", { data: { email: alice, password: PASSWORD, next: "/app/profile" } });
  expect((await own.json()).redirectTo).toBe("/app/profile");
});

test("a user who skips onboarding can finish it later from Profile", async ({ page }) => {
  await signUp(page, bea);
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: "Skip setup" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.reload();
  await expect(page).toHaveURL(/\/app$/); // skipping counts: not sent back to onboarding

  await page.goto("/app/profile");
  await page.getByRole("link", { name: "Finish setting up" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("one user can't read or change another user's data", async ({ page }) => {
  await signIn(page, bea);
  await expect(page).toHaveURL(/\/app$/);

  const mine = await (await page.request.get("/api/profile/data")).json();
  expect(mine.profile.displayName).not.toBe("Alice Tester");
  expect(JSON.stringify(mine)).not.toContain("Alice Tester");

  // Records that belong to someone else (the synthetic demo profile seeded in the test database).
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [doc] = await sql`select d.id from documents d join profiles p on p.id = d.profile_id where p.is_synthetic limit 1`;
    const [marker] = await sql`select b.id, b.value_text from biomarkers b join profiles p on p.id = b.profile_id where p.is_synthetic limit 1`;
    expect(doc && marker, "the test database should hold synthetic demo records").toBeTruthy();

    expect((await page.request.delete(`/api/documents/${doc.id}`)).status()).toBe(404);
    const patch = await page.request.patch(`/api/biomarkers/${marker.id}`, { data: { valueText: "999", unitAsReported: null, refText: null } });
    expect(patch.status()).toBe(404);

    const [stillDoc] = await sql`select id from documents where id = ${doc.id}`;
    const [stillMarker] = await sql`select value_text from biomarkers where id = ${marker.id}`;
    expect(stillDoc).toBeTruthy();
    expect(stillMarker.value_text).toEqual(marker.value_text);
  } finally {
    await sql.end();
  }

  // The demo reset is never available to signed-in accounts.
  expect((await page.request.post("/api/demo/reset")).status()).toBe(403);
});

test("forgot password: the emailed link lets the user choose a new password", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(alice);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");

  const link = await linkFromEmail(alice, /reset/i);
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await signOut(page);
  await signIn(page, alice, PASSWORD);
  await expect(page.locator("p[role=alert]")).toBeVisible(); // the old password no longer works
  await signIn(page, alice, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/app$/);
});

test("the same reset for an unknown email gets the same answer", async ({ request }) => {
  const r = await request.post("/api/auth/forgot-password", { data: { email: emailFor("nobody") } });
  expect(r.status()).toBe(200);
  expect((await r.json()).message).toMatch(/If an account exists/);
});

test("bad or reused auth links fail safely", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code");
  await expect(page).toHaveURL(/\/sign-in\?error=link_expired$/);
  await expect(page.locator("p[role=alert]")).toContainText("expired or was already used");

  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/\/sign-in\?error=invalid_link$/);
  await page.goto("/auth/callback?error=access_denied&error_description=user+cancelled");
  await expect(page).toHaveURL(/\/sign-in\?error=oauth_cancelled$/);
  await page.goto("/auth/confirm?token_hash=bogus&type=signup");
  await expect(page).toHaveURL(/\/sign-in\?error=link_expired$/);
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/sign-in\?error=link_expired$/);
});

test("Continue with Google hands off to Supabase's Google provider (redirect only)", async ({ page, request }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/api/auth/google?next=%2Fapp");

  // Only the first hop is checked. It is never followed to Google: that needs real Google credentials.
  const r = await request.get("/api/auth/google?next=/app", { maxRedirects: 0 });
  expect(r.status()).toBe(303);
  const location = new URL(r.headers()["location"]);
  expect(location.origin).toBe(new URL(process.env.E2E_SUPABASE_URL!).origin);
  expect(location.pathname).toBe("/auth/v1/authorize");
  expect(location.searchParams.get("provider")).toBe("google");
  expect(location.searchParams.get("redirect_to")).toBe("http://localhost:3400/auth/callback?next=%2Fapp");
  expect(location.searchParams.get("code_challenge_method")?.toLowerCase()).toBe("s256");
  expect(r.headers()["set-cookie"] ?? "").toMatch(/code-verifier.*HttpOnly/i);
});
