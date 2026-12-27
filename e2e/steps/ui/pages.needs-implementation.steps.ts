import { expect } from '@playwright/test';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Given, When, Then } from '../../support/fixtures';

import { configuredWebBaseURL } from './dashboard-widget-step-helpers.ts';

When("I open a valid, unused candidate offer link", async ({ page, recruitingScenario }) => {
  await recruitingScenario.prepareApprovedOffer();
  await recruitingScenario.sendApprovedOffer();
  const link = recruitingScenario.candidateOfferLink;
  if (!link) throw new Error("The recruiting scenario did not deliver a candidate offer link");
  const destination = new URL(link);
  const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "test.localhost";
  if (!destination.hostname.endsWith(`.${baseDomain}`)) {
    throw new Error("The recruiting fixture returned an unexpected candidate-offer host");
  }
  const workspaceSlug = destination.hostname.split(".")[0];
  const webBaseURL = new URL(configuredWebBaseURL());
  destination.protocol = webBaseURL.protocol;
  destination.hostname = `${workspaceSlug}.${baseDomain}`;
  destination.port = process.env.PORT ?? webBaseURL.port;
  await page.goto(destination.toString());
});

Then("I see the offer title, its document text, and the UTC response deadline", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Employment offer: People Operations Manager", exact: true })).toBeVisible();
  await expect(page.locator("pre")).toHaveText([
    "Role: People Operations Manager",
    "Location: Denver, Colorado",
    "Annual salary: USD 128,000",
    "Start date: 2026-02-02",
    "Employment type: Full-time",
  ].join("\n"));
  await expect(page.getByText(/January 8, 2030 \(UTC\)/)).toBeVisible();
});

Then("I can choose Accept offer, Decline offer, or Request changes", async ({ page }) => {
  for (const response of ["Accept offer", "Decline offer", "Request changes"]) {
    await expect(page.getByRole("button", { name: response, exact: true })).toBeVisible();
  }
});

When("I open the candidate offer response confirmation page", async ({ page }) => {
  await page.goto("/candidate-offer/responded");
});

Then("I see the heading {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
});

Then("I see that my response has been recorded and I may close the page", async ({ page }) => {
  await expect(page.getByText("Your response has been recorded. You may close this page.", { exact: true })).toBeVisible();
});

When("I open the candidate offer unavailable page", async ({ page }) => {
  await page.goto("/candidate-offer/unavailable");
});

Then("I am told the link is invalid, expired, or already used and to contact the recruiter", async ({ page }) => {
  await expect(page.getByText("This offer link is invalid, expired, or already used. Contact the recruiter for help.", { exact: true })).toBeVisible();
});

When("I open the login page without an invitation email verification prompt", async ({ page }) => {
  await page.goto("/login");
});

Then("I see the heading {string} and a prompt to choose a provider", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText("Choose a provider to create your account.", { exact: true })).toBeVisible();
});

Then("I see a sign-up button for each configured provider", async ({ page }) => {
  for (const provider of ["GitHub", "Discord"]) {
    await expect(page.getByRole("button", { name: `Sign up with ${provider}`, exact: true })).toBeVisible();
  }
});

Given("I am signed in with a verified contact email for a workspace", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
});

Given("my contractor membership has not yet been prepared", async ({ dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The verified workspace account has not been provisioned");
  const membership = await wyatt.modules.access.getContractorMembership(actor, {});
  expect(membership).toMatchObject({ ok: false, error: { code: "not_found" } });
});

When("I open contractor onboarding", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/onboarding/contractor", dashboardAcceptanceScenario.url).toString());
});

Then("I see {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  // Step: Then I see "Contractor access is being prepared"
  // From: e2e/features/pages/page-content.feature:34:5
});

Then("I see that Wyatt is checking my invitation access", async ({ page }) => {
  await expect(page.getByText("Checking your contractor invitation access…", { exact: true })).toBeVisible();
});

Given("I am signed in to Wyatt", async ({ authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
});

When("I open organization onboarding", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization", page.url()).toString());
});

Then("I see {string} and my signed-in email", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText(/^Signed in as .+@.+$/)).toBeVisible();
});

Then("I see choices to create a new organization or join an existing organization", async ({ page }) => {
  await expect(page.getByLabel(/Create a new organization/)).toBeVisible();
  await expect(page.getByLabel(/Join an existing organization/)).toBeVisible();
});

Given("I am signed in with a verified contact email", async ({ authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
});

When("I open the create organization page", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization/create", page.url()).toString());
});

Then("I see required fields for workspace name and primary operating jurisdiction", async ({ page }) => {
  await expect(page.getByLabel("Workspace name")).toHaveAttribute("required", "");
  await expect(page.getByLabel("Primary operating jurisdiction")).toHaveAttribute("required", "");
});

When("I open the join organization page", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization/join", page.url()).toString());
});

Then("I am told that a valid invitation is required and shown a link to choose another organization path", async ({ page }) => {
  await expect(page.getByText(/A valid invitation is required to join an organization/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose another organization path", exact: true })).toHaveAttribute("href", "/onboarding/organization");
});

When("I open the root page on a public host", async ({ page }) => {
  await page.goto("/");
});

Then("I see {string}, {string}, {string} and {string}", async ({ page }, arg1: string, arg2: string, arg3: string, arg4: string) => {
  for (const label of [arg1, arg2, arg3, arg4]) await expect(page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
});

When("I open the root page on a workspace host as its initial administrator", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario);
});

Then("I see the workspace name and primary operating jurisdiction", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Harbor Works", exact: true })).toBeVisible();
  await expect(page.locator("#workspace-jurisdiction").locator(".."))
    .toContainText("Ontario, Canada");
});

Then("I see that I am the initial administrator", async ({ page }) => {
  await expect(page.getByText("You are the initial administrator.", { exact: true })).toBeVisible();
});

Then("I see {string} and {string}", async ({ page }, arg1: string, arg2: string) => {
  await expect(page.getByRole("link", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: arg2, exact: true })).toBeVisible();
});
