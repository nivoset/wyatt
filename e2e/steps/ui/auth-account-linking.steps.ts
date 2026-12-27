import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

Given("I am signed in to my existing Wyatt account", async ({ authScenario }) => {
  await authScenario.signIn("development-github");
  await authScenario.rememberExistingAccount();
});

When("I start linking an unlinked GitHub or Discord identity", async ({ authScenario, page }) => {
  await expect(page.getByText("Discord not connected")).toBeVisible();
  await authScenario.startLinkingDiscord();
});

When("the provider does not return the same verified email as my Wyatt account", async ({ authScenario }) => {
  await authScenario.waitForDiscordLink();
});

Then("Wyatt links the provider identity only after I complete the explicit linking flow", async ({ page }) => {
  await expect(page.getByText("Discord connected")).toBeVisible();
});

Then("the provider identity authenticates as my existing Wyatt account", async ({ page, authScenario }) => {
  const existingEmail = await authScenario.signInWithLinkedDiscord();
  await expect(page.getByText(`Signed in as ${existingEmail}`)).toBeVisible();
});

Given("I already have a Wyatt account with a verified email address", async ({ authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signIn("development-github");
  await authScenario.rememberExistingAccount();
});

When("I sign in with an unlinked GitHub or Discord identity", async ({ authScenario }) => {
  await authScenario.signOut();
  await authScenario.beginSignIn("development-discord");
});

When("the provider returns that same email address as verified", async ({ authScenario }) => {
  await authScenario.completeSignIn();
});

Then("Wyatt links the provider identity to my existing account", async ({ page }) => {
  await expect(page.getByText("Discord connected")).toBeVisible();
});

Then("I receive a session for that existing account", async ({ page, authScenario }) => {
  await expect(page.getByText(`Signed in as ${authScenario.getExistingAccountEmail()}`)).toBeVisible();
});

Given("I do not already have a Wyatt account for this provider identity", async ({ authScenario, page }) => {
  await authScenario.useDifferentVerifiedEmail();
  await authScenario.signIn("development-github");
  await authScenario.rememberExistingAccount();
  await expect(page.getByText("Discord not connected")).toBeVisible();
  await authScenario.signOut();
});

Given("the provider email does not match an existing Wyatt account as verified", async ({ authScenario }) => {
  await authScenario.useDifferentVerifiedEmail();
});

When("I choose to sign up with GitHub or Discord", async ({ page }) => {
  await page.goto("/login");
  const discordSignUp = page.getByRole("button", { name: "Sign up with Discord" });
  await expect(discordSignUp).toBeVisible();
  const returnedToAccountSettings = page.waitForURL((url) => url.pathname === "/settings/connected-accounts");
  await discordSignUp.click();
  await returnedToAccountSettings;
});

Then("Wyatt creates an account for my provider identity", async ({ page, authScenario }) => {
  const signedIn = page.getByText(/^Signed in as /);
  await expect(signedIn).toBeVisible();
  const identity = (await signedIn.textContent())?.match(/^Signed in as (.+)$/);
  const email = identity?.[1];
  expect(email).toBeTruthy();
  expect(email).not.toBe(authScenario.getExistingAccountEmail());
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  expect(response.ok()).toBe(true);
  const session = await response.json() as { user?: { id?: string; email?: string } };
  expect(session.user).toMatchObject({ id: expect.any(String), email });
  expect(session.user?.id).not.toBe(authScenario.getProviderUserId());
  await expect(page.getByText("Discord connected")).toBeVisible();
});
Given("I am not signed in", async ({ page }) => {
  await page.context().clearCookies();
  await mockAuthenticationEndpoints(page);
});

Given("I am on the login page and sign-up cannot be started", async ({ page }) => {
  await page.context().clearCookies();
  await mockAuthenticationEndpoints(page);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
});

async function mockAuthenticationEndpoints(page: Page): Promise<void> {
  await page.route("**/api/auth/**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Authentication is disabled in UI-only E2E tests" }),
    }),
  );
}

When("I try to sign up with GitHub", async ({ page }) => {
  await page.getByRole("button", { name: "Sign up with GitHub" }).click();
});

Then("I see a retryable sign-up error", async ({ page }) => {
  await expect(page.locator("p[role='alert']")).toHaveText("Wyatt could not start sign-up with GitHub. Try again.");
});

Then("I can try signing up with GitHub again", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeEnabled();
});

Given("development OAuth is enabled for this Wyatt deployment", async () => {
  expect(process.env.WYATT_AUTH_DEV_PROVIDER).toBe("true");
});
