import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

When("I open the login route", async ({ page }) => {
  await page.goto("/login");
});

Then("that provider is not offered as an available sign-in choice", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up with Discord" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up with Google" })).toHaveCount(0);
});

When("I visit the Wyatt login page", async ({ page }) => {
  await page.goto("/login");
});

Given("I have no active Wyatt session", async ({ page }) => {
  await page.context().clearCookies();
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  expect(response.ok()).toBe(true);
  expect(await response.json()).toBeNull();
});

Then("I see an option to use the local development test account", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Use local test account" })).toBeVisible();
});

When("I choose the local development test account", async ({ page }) => {
  const signedIn = page.waitForURL((url) => url.pathname === "/settings/connected-accounts");
  await page.getByRole("button", { name: "Use local test account" }).click();
  await signedIn;
});

Then("I am signed in as Wyatt's local development test account", async ({ page }) => {
  await expect(page.getByText("Signed in as local-test-account@wyatt.test")).toBeVisible();
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({
    user: { email: "local-test-account@wyatt.test", emailVerified: true },
  });
});

Then("I see an option to use the small-business administrator test account", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Use small-business test account" })).toBeVisible();
});

When("I choose the small-business administrator test account", async ({ page }) => {
  const signedIn = page.waitForURL((url) => url.pathname === "/settings/connected-accounts");
  await page.getByRole("button", { name: "Use small-business test account" }).click();
  await signedIn;
});

Then("I am signed in as the small-business administrator test account", async ({ page }) => {
  await expect(page.getByText("Signed in as small-business-admin@wyatt.test")).toBeVisible();
});

Then("I see an option to use the contractor test account", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Use contractor test account" })).toBeVisible();
});

When("I choose the contractor test account", async ({ page }) => {
  const signedIn = page.waitForURL((url) => url.pathname === "/settings/connected-accounts");
  await page.getByRole("button", { name: "Use contractor test account" }).click();
  await signedIn;
});

Then("I am signed in as the contractor test account", async ({ page }) => {
  await expect(page.getByText("Signed in as contractor@wyatt.test")).toBeVisible();
});
Then("I see the available sign-in providers", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Create a Wyatt account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up with Discord" })).toBeVisible();
});

Then("I can choose GitHub or Discord", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sign up with Discord" })).toBeEnabled();
});
Given("I am viewing the login route", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
});

When("I choose a configured sign-in provider", async ({ authScenario }) => {
  await authScenario.signUpWithProvider("development-github");
});

Then("I am redirected to that provider to authenticate", async ({ page, authScenario }) => {
  const authorizationURL = new URL(authScenario.getProviderAuthorizationURL());
  expect(authorizationURL.pathname).toBe("/api/dev-oauth/authorize");
  expect(authorizationURL.searchParams.get("client_id")).toBe("wyatt-dev-github");
  await expect(page).toHaveURL(/\/settings\/connected-accounts$/);
});

Then("Wyatt does not receive my provider password", async ({ page, authScenario }) => {
  expect(authScenario.getProviderSignUpRequestBodies().some((body) => /\bpassword\b/i.test(body))).toBe(false);
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
});
Given("I started sign-in with a configured provider", async ({ authScenario }) => {
  await authScenario.prepareWorkspaceSignIn();
});

When("the provider confirms my identity and returns me to Wyatt", async ({ authScenario }) => {
  await authScenario.confirmWorkspaceSignIn();
});

Then("Wyatt creates or authenticates my provider account", async ({ page, authScenario }) => {
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  expect(response.ok()).toBeTruthy();
  const session = await response.json() as { user?: { id?: string } };
  expect(session.user?.id).toBe(authScenario.getProviderUserId());
});

Then("Wyatt grants organization-scoped access only after matching my account to the organization resolved for this host", async ({ page, authScenario }) => {
  expect(new URL(page.url()).host).toBe(new URL(authScenario.getWorkspaceURL()).host);
  await expect(page.getByText("You are the initial administrator.", { exact: true })).toBeVisible();
});

Then("I continue to the intended destination or the onboarding step required by my account state", async ({ page, authScenario }) => {
  await expect(page).toHaveURL(authScenario.getWorkspaceURL());
});
Given("I started sign-in from an organization-specific Wyatt host", async ({ authScenario }) => {
  await authScenario.prepareCrossOrganizationSignIn();
});

When("the returned identity is bound to a different organization", async ({ authScenario }) => {
  await authScenario.confirmWorkspaceSignIn();
});

Then("Wyatt rejects the session for this host", async ({ page, authScenario }) => {
  await expect(page).toHaveURL(authScenario.getWorkspaceURL());
  await expect(page.getByText("You are the initial administrator.", { exact: true })).toHaveCount(0);
});

Then("I see a sign-in error that does not disclose another organization's information", async ({ page }) => {
  await expect(page.locator("p[role='alert']")).toHaveText(
    "Wyatt could not verify access to this workspace. Sign in with an authorized account to continue.",
  );
  await expect(page.locator("body")).not.toContainText("Auth Flow Workspace");
});

Given("I started a sign-in attempt with a configured provider", async ({ authScenario }) => {
  await authScenario.beginSignIn("development-github");
});

When("I decline authorization or cancel the provider flow", async ({ authScenario }) => {
  await authScenario.returnProviderError("access_denied", "Authorization was cancelled");
});

When("the provider returns an error or the callback cannot be validated", async ({ authScenario }) => {
  await authScenario.returnProviderError("server_error", "provider-secret-token=do-not-display");
});

Then("I do not gain a signed-in session", async ({ authScenario }) => {
  expect(await authScenario.hasSignedInSession()).toBe(false);
});

Then("I see a clear way to try again", async ({ page }) => {
  await expect(page.locator("p[role='alert']")).toHaveText("Sign-in was cancelled. Choose a provider to try again.");
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
});
Then("I see a recoverable sign-in error without secrets or provider tokens", async ({ page }) => {
  await expect(page.locator("p[role='alert']")).toHaveText("Sign-in could not be completed. Choose a provider to try again.");
  await expect(page.getByRole("button", { name: "Sign up with GitHub" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("provider-secret-token");
});

When("I sign out from connected accounts", async ({ page }) => {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
});

Then("the public home is visible and my session is cleared", async ({ page }) => {
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "A clearer home for people operations." })).toBeVisible();
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  expect(response.ok()).toBe(true);
  expect(await response.json()).toBeNull();
});
